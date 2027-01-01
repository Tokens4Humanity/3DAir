import {clamp,diff,ease} from './motion.js'
import {defaultGlobeScale} from './view.js'
import {photoHost} from './visible-requests.js'
import {globeSampling} from './scenery-memory.js'
import {TurnReuse,viewFootprint} from './overhead-metrics.js'
import {waterShader} from './water-shader.js'
import {groundShader} from './ground-shader.js'
import {GroundPass} from './ground-pass.js'
import {OverheadAircraft} from './overhead-aircraft.js'

const $=id=>document.getElementById(id)
const deg=Math.PI/180
const unavailable='Overhead view unavailable. You can still orbit the aircraft.'
const resolution=896
// Widen the lens at the same camera height. Doubling tan(fov/2)
// doubles the ground radius, including the minimum and cruise caps.
export function overviewAperture(scale=defaultGlobeScale){
 return 2*Math.atan(Math.tan(60*deg)*scale)
}
// Crop the border by two percent. This leaves a few pixels for the
// aircraft to travel between overhead passes without an exposed edge.
const fill=.96
// North-up secondary camera. Its footprint follows the nearby ground seen
// below the horizon as the orbit turns. Avoid pumping the scale with GPS noise.
export function overviewWidth(agl,scale=defaultGlobeScale){
 const h=Math.max(0,agl)
 return scale*clamp(8.4*h+84+ease(clamp((h-350)/560,0,1))*(.4*h+42),750,86000)
}
export function overviewHeight(width,scale=defaultGlobeScale){
 return width/(2*Math.tan(overviewAperture(scale)*.5))
}
// Cesium divides screen-space error by 2*tan(fov/2). Scale the sample
// target with the lens to preserve the original sampling before applying
// the altitude-specific distance falloff below.
export function overviewDetail(agl,large,scale=defaultGlobeScale){
 const approach=1-ease(clamp((agl-430)/550,0,1))
 return scale*((large?665:570)+approach*95)
}
// Cesium calculates its distance bias once per scene from the oblique
// flight camera. That value would make the globe's detail change whenever
// the pilot looks up or down. Give the visible overhead pass its own curve.
// The density slot is internal to Cesium 1.148. If absent, use the regular
// unbiased pass. No other traversal or tile source is involved.
export function updateGlobeTiles(layer,state,pass,scale,agl,depth){
 const enabled=layer.dynamicScreenSpaceError,factor=layer.dynamicScreenSpaceErrorFactor
 const density=layer._dynamicScreenSpaceErrorComputedDensity,ratio=state.pixelRatio
 const bias=scale>1&&depth>0&&Number.isFinite(density)?ease(clamp((agl-300)/650,0,1)):0
 try{
  layer.dynamicScreenSpaceError=bias>0
  if(bias>0){
   // Preserve the near range. At cruise the surrounding terrain needs
   // fewer samples. Cesium subtracts a distance-dependent pixel allowance
   // before dividing by pixelRatio, so normalize by the current threshold.
   const cruise=ease(clamp((agl-1800)/3500,0,1))
   state.pixelRatio=ratio/(1+bias*(.2-.1*cruise))
   layer._dynamicScreenSpaceErrorComputedDensity=.125/depth
   layer.dynamicScreenSpaceErrorFactor=7*bias*state.pixelRatio*layer.maximumScreenSpaceError
  }
  return layer.updateForPass(state,pass)
 }finally{
  if(bias>0){
   layer._dynamicScreenSpaceErrorComputedDensity=density
   layer.dynamicScreenSpaceErrorFactor=factor
   state.pixelRatio=ratio
  }
  layer.dynamicScreenSpaceError=enabled
 }
}
export function cameraBearing(dx,dy,heading){
 // The flight camera orbits from the other side of the aircraft.
 return diff(heading,Math.atan2(dx,-dy)/deg+180)
}
const overlay=`
 ${waterShader}
 ${groundShader}
 uniform sampler2D overhead;
 uniform sampler2D overheadDepth;
 uniform vec3 mapEye;
 uniform mat3 mapBasis;
 uniform vec3 mapLens;
 uniform float mapCloud;
 uniform float flightHeight;
 uniform vec2 shift;
 in vec2 v_textureCoordinates;
 void main(){
  vec2 p=v_textureCoordinates-.5;
  if(dot(p,p)>.25)discard;
  vec2 st=p*.96+.5+shift;
  vec3 c=texture(overhead,st).rgb;
  float solar=lightDir.z+sqrt(2.*max(.03,flightHeight)/6371.);
  float day=smoothstep(-.14,.095,solar);
  float shade=smoothstep(.7,1.,mapCloud)*(1.-smoothstep(2.6,6.,flightHeight));
  float gold=(1.-smoothstep(.035,.41,solar))*smoothstep(-.17,-.015,solar)*(1.-.7*shade);
  vec3 lamps=vec3(0.);
  if((seaCenter.z>.0||nightCenter.z>.0)&&mapLens.x>.0){
   // This orthogonal-to-ground view has a single perspective frustum.
   // Its depth attachment uses standard, non-logarithmic WebGL depth.
   float z=texture(overheadDepth,st).r;
   if(z>0.&&z<1.){
    float depth=mapLens.x*mapLens.y/(mapLens.y-z*(mapLens.y-mapLens.x));
    vec3 local=vec3((st-.5)*mapLens.z,-1.)*depth;
    float dist=length(local);
    vec3 relative=mapBasis*local;
    float angle=mapLens.z*.96/czm_viewport.w;
    if(seaCenter.z>.0){
     vec3 horizon=mix(vec3(.74,.858,.958),vec3(.965,.696,.566),gold);
     horizon=mix(vec3(.075,.118,.213),mix(horizon,vec3(.69,.733,.77),.74*shade),day);
     vec3 zenith=mix(vec3(.16,.42,.71),vec3(.038,.157,.381),smoothstep(.0,12.,heightKm));
     zenith=mix(vec3(.009,.027,.077),zenith,day);
     c=seaSurface(c,local/dist,mapEye+relative,dist,horizon,zenith,shade,angle);
    }
    if(nightCenter.z>.0&&day<.998){
     lamps=nightEmission(mapEye,relative,dist,.024,local.z/dist,angle)*pow(1.-day,1.38);
    }
   }
  }
  out_FragColor=vec4(surfaceLight(c,gold,day)+lamps,1.);
 }`

// One Cesium scene, two visible cameras. The active 3D scenery is drawn
// directly to a GPU attachment and composited above the atmosphere.
// Nothing is read to the CPU, saved, or requested outside Cesium.
export class OverheadView{
 constructor(world){
  this.w=world
  const C=world.C
  this.root=$('overview')
  this.dial=$('lookAround')
  this.plane=this.dial.querySelector('.ship')
  this.marker=new OverheadAircraft(this.plane)
  this.sector=this.dial.querySelector('.sector')
  this.wedge=this.sector.querySelector('path')
  this.toggle=$('showOverview')
  this.restore=$('restoreOverview')
  this.sizeButton=$('sizeOverview')
  this.stats={draws:0,passes:0}
  this.reuse=new TurnReuse()
  this.groundPass=new GroundPass()
  this.visible=[]
  this.credits=new Map()
  this.collector={addCreditToNextFrame:c=>this.credits.set(c.id,c)}
  this.extent=1
  this.selected=0
  this.camera=new C.Camera(world.scene)
  this.center=new C.Cartesian3()
  this.shift=new C.Cartesian2()
  this.delta=new C.Cartesian3()
  this.mapEye=new C.Cartesian3()
  this.mapBasis=new C.Matrix3()
  this.mapLens=new C.Cartesian3()
  this.mapAnchor=new C.Cartesian2()
  this.sidePlanes=Array.from({length:8},()=>new C.Cartesian4())
  this.camera.frustum=new C.PerspectiveFrustum({aspectRatio:1,near:2,far:150000})
  this.setRadiusScale()
  this.span=2000
  this.commands=[]
  this.pass=new C.Cesium3DTilePassState({pass:C.Cesium3DTilePass.RENDER,camera:this.camera,commandList:this.commands})
  this.observer=new ResizeObserver(()=>this.resize())
  this.observer.observe(this.root)
  this.observer.observe($('credits'))
  this.observer.observe($('sceneSettings'))
  this.observer.observe($('cameras'))
  try{this.toggle.checked=localStorage.getItem('3dair.overview')!=='off'}catch{}
  this.toggle.onchange=()=>{
   try{localStorage.setItem('3dair.overview',this.toggle.checked?'on':'off')}catch{}
   this.restore.hidden=this.toggle.checked
   if(!this.toggle.checked){this.hide();this.reuse.last=null}
   else if($('viewer').classList.contains('follow')){
    // The flight may have started or changed paint with the globe closed.
    this.w.prepareAircraft().catch(e=>this.fail(e))
   }
  }
  this.restore.hidden=this.toggle.checked
  this.restore.onclick=()=>this.setOpen(true)
  $('dismissOverview').onclick=()=>this.setOpen(false)
  this.sizeButton.onclick=()=>this.setLarge(!this.large)
  const look=(x,y)=>{
   if(!this.active)return
   world.target.a=cameraBearing(x,y,this.heading)
   if(world.target.e>73)world.target.e=12
  }
  this.dial.onclick=e=>{
   const r=this.dial.getBoundingClientRect()
   const x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2
   if(!e.detail||Math.hypot(x,y)<=Math.min(r.width*.155,this.large?26:18)){
    // Let the user match the terrain in the circle to the full 3D view.
    world.pose('above')
    world.target.a=cameraBearing(0,-1,this.heading)
    world.target.e=88
   }else look(x,y)
  }
  this.dial.onkeydown=e=>{
   const v={ArrowUp:[0,-1],ArrowRight:[1,0],ArrowDown:[0,1],ArrowLeft:[-1,0]}[e.key]
   if(v){e.preventDefault();look(...v)}
  }
 }
 get radius(){return this.extent*fill/2}
 get settled(){
  return !!this.captured&&this.complete&&this.drawDetail===this.detail&&
   Math.max(Math.abs(this.shift.x),Math.abs(this.shift.y))<.0002&&Math.abs(this.span/this.extent-1)<.001
 }
 setRadiusScale(scale=defaultGlobeScale){
  this.radiusScale=scale
  this.camera.frustum.fov=overviewAperture(scale)
 }
 setOpen(open){
  if(open&&this.failed){
   this.failed=false
   this.toggle.disabled=false
   if($('message').textContent===unavailable)this.w.notice('')
  }
  this.toggle.checked=open
  this.toggle.onchange()
  $('orbit').focus({preventScroll:true})
 }
 setLarge(large){
  this.large=large
  this.root.classList.toggle('large',large)
  const label=large?'Shrink overhead view':'Enlarge overhead view'
  this.sizeButton.title=label
  this.sizeButton.setAttribute('aria-label',label)
  this.sizeButton.setAttribute('aria-pressed',String(large))
  this.resize()
 }
 resize(){
  this.menu=null
  if(!this.active)return
  const {C,scene,aircraft}=this.w
  const r=this.dial.getBoundingClientRect()
  if(!r.width||!r.height)return
  this.bounds={l:r.left,r:r.right,t:r.top,b:r.bottom}
  const sx=scene.drawingBufferWidth/this.w.width,sy=scene.drawingBufferHeight/this.w.height
  const rect=new C.BoundingRectangle(Math.round(r.x*sx),Math.round((this.w.height-r.bottom)*sy),Math.round(r.width*sx),Math.round(r.height*sy))
  if(this.options&&C.BoundingRectangle.equals(this.options.viewport,rect)&&this.path){
   aircraft.canvas.style.clipPath=this.path
   return
  }
  if(this.options)C.RenderState.removeFromCache(this.options)
  this.options={viewport:rect}
  this.renderState=C.RenderState.fromCache(this.options)
  if(this.quad)this.quad.renderState=this.renderState
  const x=r.left+1,y=r.top+r.height/2,d=r.width-2,a=d/2
  // Leave the inset unobstructed when a magnified wing covers the corner.
  const path='M0 0H'+this.w.width+'V'+this.w.height+'H0Z M'+x+' '+y+'a'+a+' '+a+' 0 1 0 '+d+' 0a'+a+' '+a+' 0 1 0 -'+d+' 0Z'
  this.path='path(evenodd, "'+path+'")'
  aircraft.canvas.style.clipPath=this.path
 }
 hide(){
  this.reuse.stop()
  this.groundPass.clear()
  this.needed=false
  this.confirm=false
  this.complete=false
  this.active=false
  this.root.hidden=true
  this.selected=this.groundCount=this.buildingCount=0
  this.previous=0
  this.captured=0
  this.visible.length=0
  this.commands.length=0
  this.credits.clear()
  this.path=null
  this.w.aircraft.canvas.style.clipPath=''
 }
 // Count real surface meshes, ignoring temporary fill and imagery changes.
 // A discarded mesh will be replaced by a new object on its next load.
 observeGround(overhead){
  const tiles=this.w.scene.globe._surface?._tilesToRender
  if(!tiles)return 0
  for(const t of tiles)if(t.data?.mesh)this.reuse.seen(t.data.mesh,overhead)
  return tiles.length
 }
 fail(err){
  this.failed=true
  this.hide()
  this.toggle.checked=false
  this.toggle.disabled=true
  this.restore.hidden=false
  this.w.notice(unavailable)
  console.warn('Overhead view unavailable',err?.message?.split('?')[0])
 }
 follow(f,frame,agl,surface,progress){
  if(this.failed)return
  try{this.position(f,frame,agl,surface,progress)}catch(e){this.fail(e)}
 }
 position(f,frame,agl,surface,progress){
  const terrain=this.w.mode==='terrain'
  // Compile the inset and render its aircraft icon during the map handoff.
  // This uses only the local exterior. Tile traversal still starts when
  // the circle becomes visible, and a closed circle does no work.
  if(this.toggle.checked&&(this.w.entrance||progress===0)){
   if(!this.quad){
    this.initialize(this.w.scene.context)
    void this.quad.shaderProgram.vertexAttributes
   }
   const air=this.w.aircraft
   if(air.body&&air.serial!==this.marker.serial)this.marker.update(air,performance.now())
  }
  // Hide only when a panel actually extends over the dial. Recheck on
  // layout or menu changes, without forcing a layout read on every frame.
  const menu=!$('sceneSettings').hidden?$('sceneSettings'):!$('cameras').hidden?$('cameras'):null
  if(menu!==this.menu){
   this.menu=menu
   this.blocked=!!menu&&(this.w.width<=650||!this.bounds||menu.getBoundingClientRect().bottom+8>this.bounds.t)
  }
  const covered=$('info').open||menu&&this.blocked
  const ready=terrain?this.w.scene.globe.show:this.w.photo?.show
  if(this.w.entrance||!this.toggle.checked||progress<.18||!ready||covered||!$('viewer').classList.contains('follow')||$('viewer').classList.contains('hiddenUI')){
   if(this.active)this.hide()
   return
  }
  if(this.active&&this.terrain!==terrain)this.hide()
  if(!this.active){
   if(this.terrain!=null&&this.terrain!==terrain)this.reuse.reset()
   this.terrain=terrain
   this.root.hidden=false
   this.active=true
   this.resize()
  }
  this.heading=f.heading
  this.plane.style.transform='rotate('+f.heading+'deg)'
  const {C}=this.w,c=this.camera
  const width=overviewWidth(agl,this.radiusScale)/fill,now=performance.now()
  this.marker.update(this.w.aircraft,now)
  this.reuse.frame(now,this.w.cam.a)
  const dt=now-this.previous
  if(!this.previous)this.startedAt=now
  this.previous=now
  // Smooth the scale, including changes between buildings and a valley.
  this.span=!this.captured||Math.abs(this.span/width-1)>.55?width:
   this.span+(width-this.span)*(1-Math.exp(-dt/1500))
  const {tileBudget,width:screenWidth,height:screenHeight,globePressure}=this.w
  const sampling=terrain?1:globeSampling(tileBudget,this.radiusScale,screenWidth,screenHeight,globePressure.scale)
  this.detail=overviewDetail(agl,this.large,this.radiusScale)*sampling
  const depth=overviewHeight(this.span,this.radiusScale)
  this.clearance=agl
  this.depth=depth
  this.height=surface+depth
  this.frame=frame
  this.footprint(frame,agl,this.span*fill)
  c.frustum.near=Math.max(2,depth*.002)
  C.Cartesian3.fromDegrees(f.lon,f.lat,this.height,C.Ellipsoid.WGS84,c.position)
  C.Cartesian3.fromElements(frame[0],frame[1],frame[2],c.right)
  C.Cartesian3.fromElements(frame[4],frame[5],frame[6],c.up)
  C.Cartesian3.fromElements(-frame[8],-frame[9],-frame[10],c.direction)
  this.pass.cullingVolume=c.frustum.computeCullingVolume(c.positionWC,c.directionWC,c.upWC)
  // Reject the corners of the square target. Keep the six original
  // frustum planes, then complete a twelve-sided approximation of the rim.
  const planes=this.pass.cullingVolume.planes
  const cosine=Math.cos(c.frustum.fov*.5),sine=Math.sin(c.frustum.fov*.5)
  for(let i=0;i<8;i++){
   const a=(i+1+Math.floor(i/2))*Math.PI/6,s=Math.sin(a),b=Math.cos(a)
   const p=this.sidePlanes[i]
   p.x=c.right.x*b+c.up.x*s;p.y=c.right.y*b+c.up.y*s;p.z=c.right.z*b+c.up.z*s
   p.x=p.x*cosine+c.direction.x*sine
   p.y=p.y*cosine+c.direction.y*sine
   p.z=p.z*cosine+c.direction.z*sine
   p.w=-C.Cartesian3.dot(p,c.position)
   planes[6+i]=p
  }
  // Translate at ground level between redraws. The short travel limit
  // bounds perspective drift for buildings above the ground.
  C.Cartesian3.subtract(c.position,this.center,this.delta)
  this.shift.x=C.Cartesian3.dot(c.right,this.delta)/this.extent
  this.shift.y=C.Cartesian3.dot(c.up,this.delta)/this.extent
 }
 footprint(frame,agl,width){
  const path=viewFootprint(this.w.scene.camera,frame,agl,width)
  if(path!==this.area){
   this.area=path
   this.wedge.setAttribute('d',path)
  }
 }
 initialize(context){
  const C=this.w.C
  const {atmo}=this.w
  this.image=new C.FramebufferManager({depthStencil:true,supportsDepthTexture:true})
  this.image.update(context,resolution,resolution)
  this.image.getColorTexture().sampler=new C.Sampler({minificationFilter:C.TextureMinificationFilter.LINEAR_MIPMAP_LINEAR})
  this.draw=new C.PassState(context)
  this.draw.framebuffer=this.image.framebuffer
  this.draw.viewport=new C.BoundingRectangle(0,0,resolution,resolution)
  this.clear=new C.ClearCommand({color:new C.Color(.135,.21,.29,1),depth:1,stencil:0})
  this.quad=context.createViewportQuadCommand(overlay,{pass:C.Pass.OVERLAY,owner:this,
   renderState:this.renderState,uniformMap:{
    ...atmo.water.uniforms,...atmo.night.uniforms,lightDir:()=>atmo.light,anchor:()=>this.mapAnchor,heightKm:()=>this.capturedHeight,flightHeight:()=>atmo.h,
    mapCloud:()=>atmo.overcast??0,mapEye:()=>this.mapEye,mapBasis:()=>this.mapBasis,mapLens:()=>this.mapLens,
    overheadDepth:()=>this.image.getDepthStencilTexture()??context.defaultTexture,
    overhead:()=>this.image.getColorTexture(),shift:()=>this.shift}})
 }
 update(state){
  if(!this.active||!state.passes.render||!this.renderState)return
  try{this.render(state)}catch(e){this.fail(e)}
 }
 render(state){
  const {context}=state
  const {C,scene,photo,buildings}=this.w
  const layer=this.terrain?buildings:photo
  const globe=this.terrain?scene.globe:null
  const delay=this.previous-this.captured
  const travel=Math.max(Math.abs(this.shift.x),Math.abs(this.shift.y))
  const scaleChange=Math.abs(this.span/this.extent-1)
  const resting=travel<.0002&&scaleChange<.001&&(!layer.show||layer.tilesLoaded)&&(!globe||globe.tilesLoaded)
  // Draw often during the initial refinement. Once the area is covered,
  // let the aircraft's displacement determine when a new pass is needed.
  // The GPU shifts the existing image on every frame in between.
  const main=!this.w.globeOnly
  const spinning=main&&this.previous-this.w.turnTime<620&&this.selected>100
  // When the primary view leaves space in the request queue, draw newly
  // available ground sooner. Under load or during an orbit, yield to it.
  const pending=layer.statistics.numberOfPendingRequests,processing=layer.statistics.numberOfTilesProcessing
  const space=!globe&&pending<24&&processing<48
  let refining=space?clamp(36+.025*this.selected,44,94):clamp(72+.15*Math.max(0,this.selected-520),88,310)
  // The inset can show the current GPU image between batches. Give the
  // main camera longer to turn incoming streets into visible geometry.
  // Travel and scale changes still force an immediate pass below.
  if(main&&!globe&&this.selected>60)refining=Math.max(refining,space?90:173)
  // The main traversal runs last. Its previous request list shows when
  // it has no more candidates competing for the next batch. Refill the
  // visible globe sooner then, but back off if decoding is falling behind.
  const idle=!main||this.previous-this.startedAt>4900&&layer._requestedTiles?.length===0
  if(!globe&&idle&&pending<28&&processing<68){
   refining=clamp((main?46:32)+.009*this.selected,36,72)
  }
  const interval=spinning?485:this.needed?refining:this.confirm?140:resting?1250:this.previous-this.startedAt>3550?560:148
  // When the whole visible globe has settled, the same GPU image is
  // already on screen. Traversing it periodically can reload intermediate
  // levels that the main camera released. Keep its actual drawn tiles alive
  // and resume on displacement, zoom, expiry or a different detail target.
  const redraw=!this.captured||!this.settled&&(delay>interval||travel>.017||scaleChange>.04)
  // Keep the current inset's displayed tiles and in-flight requests live
  // while reusing its render target. Avoid a second full scene traversal
  // between updates. Fall back to the full pass if the API changes.
  const touch=C.Cesium3DTilesetTraversal?.touchTile
  const share=touch&&layer._selectedTiles&&layer._requestedTilesInFlight
  if(share&&!redraw&&this.selected){
   if(globe)this.groundPass.retain(globe)
   for(const tile of this.visible){
    if(tile.isDestroyed()){this.complete=false;continue}
    if(tile.contentExpired||this.complete&&!tile.contentAvailable)this.complete=false
    touch(tile,state)
   }
   for(const c of this.credits.values())state.creditDisplay.addCreditToNextFrame(c)
   state.commandList.push(this.quad)
   return
  }
  const fovea=layer.foveatedScreenSpaceError
  const us=context.uniformState
  const host=photoHost,servers=C.RequestScheduler.requestsByServer
  const limit=!globe&&servers[host]
  // After first coverage, reserve slots for the flight view during entry
  // and turns. The isolated globe test has no competing camera. This
  // override exists only inside this synchronous, visible pass.
  const busy=this.previous-this.w.turnTime<1000||this.previous-this.startedAt<4900||
   !globe&&layer._requestedTiles?.length>0
  const yieldToMain=main&&this.selected>75&&busy&&limit>18
  const {pixelRatio,camera,cullingVolume,commandList,useLogDepth,creditDisplay,fog}=state
  this.rendering=true
  try{
   if(!this.quad)this.initialize(context)
   this.commands.length=0
   // Preserve the exact visible inset's attributions between render
   // passes. Cesium still merges and displays all credits every frame.
   this.credits.clear()
   state.creditDisplay=this.collector
   state.useLogDepth=false
   layer.foveatedScreenSpaceError=false
   us.updateCamera(this.camera)
   if(globe){
    // The widget owns beginFrame and endFrame. Render the same quadtree
    // between them, before Scene renders it again for the flight camera.
    // Consume its commands here before Cesium recycles them for that view.
    state.pixelRatio=context.drawingBufferHeight/(resolution*this.radiusScale)
    state.commandList=this.commands
    state.cullingVolume=this.pass.cullingVolume
    state.camera=this.camera
    state.fog={...fog,enabled:false,renderable:false}
    this.groundPass.render(globe,state)
    this.groundCount=this.observeGround(true)
    this.groundPass.retain(globe)
   }
   state.pixelRatio=context.drawingBufferHeight/(this.detail*layer.maximumScreenSpaceError)
   // Once the flight camera has settled, share normal Cesium priorities.
   if(yieldToMain)servers[host]=18
   if(layer.show)updateGlobeTiles(layer,state,this.pass,globe?1:this.radiusScale,this.clearance,this.depth)
   for(const c of this.credits.values())creditDisplay.addCreditToNextFrame(c)
   this.stats.passes++
   const lastSelected=this.selected
   this.selected=layer.show?layer.statistics.selected:0
   if(globe){
    this.buildingCount=this.selected
    this.selected+=this.groundCount
   }
   this.needed=globe&&!globe.tilesLoaded||layer.show&&!!(layer._requestedTiles?.length||layer._requestedTilesInFlight?.some(t=>t._touchedFrame===state.frameNumber))
   const settled=!globe&&!this.needed&&this.selected>0&&layer.memoryAdjustedScreenSpaceError<=layer.maximumScreenSpaceError+.01
   this.complete=settled&&lastSelected===this.selected&&!layer.statistics.numberOfTilesProcessing
   this.confirm=settled&&!this.complete
   this.drawDetail=this.detail
   if(share){
    this.visible.length=0
    if(layer.show){
     for(const tile of layer._selectedTiles)this.visible.push(tile)
     for(const tile of layer._requestedTilesInFlight)if(tile._touchedFrame===state.frameNumber)this.visible.push(tile)
    }
   }
   if(redraw)this.clear.execute(context,this.draw)
   for(const cmd of this.commands){
    // A tileset may also enqueue scene lighting work on its first pass.
    // Cesium runs those commands once through its compute engine, with
    // separate output textures. Only draw commands belong in the inset.
    if(cmd.pass===C.Pass.COMPUTE){
     commandList.push(cmd)
    }else if(redraw){
     if(cmd.pass!=null)us.updatePass(cmd.pass)
     cmd.execute(context,this.draw)
    }
   }
   if(redraw){
    this.image.getColorTexture().generateMipmap()
    this.stats.draws++
    this.captured=this.previous
    this.extent=this.span
    C.Cartesian3.clone(this.camera.position,this.center)
    this.capturedHeight=this.height*.001
    C.Cartesian3.multiplyByScalar(this.center,.001,this.mapEye)
    C.Matrix4.getMatrix3(this.frame,this.mapBasis)
    const lens=this.camera.frustum
    this.mapLens.x=this.image.getDepthStencilTexture()?lens.near*.001:0
    this.mapLens.y=lens.far*.001
    this.mapLens.z=2*Math.tan(lens.fov/2)
    const offset=C.Cartesian3.subtract(camera.positionWC,this.center,this.delta)
    this.mapAnchor.x=this.w.atmo.anchor.x-C.Cartesian3.dot(offset,this.camera.right)*.001
    this.mapAnchor.y=this.w.atmo.anchor.y-C.Cartesian3.dot(offset,this.camera.up)*.001
    this.shift.x=this.shift.y=0
   }
   commandList.push(this.quad)
  }finally{
   if(yieldToMain)servers[host]=limit
   this.rendering=false
   layer.foveatedScreenSpaceError=fovea
   Object.assign(state,{pixelRatio,camera,cullingVolume,commandList,useLogDepth,creditDisplay,fog})
   us.updateCamera(camera)
  }
 }
 isDestroyed(){return false}
 destroy(){
  this.observer.disconnect()
  this.hide()
  if(this.options)this.w.C.RenderState.removeFromCache(this.options)
  this.image?.destroy()
  this.marker.destroy()
  this.quad?.shaderProgram.destroy()
  return this.w.C.destroyObject(this)
 }
}
