import {FlightView} from './flight-view.js'
import {NearbyTraffic} from './nearby.js'
import {TerrainLabels} from './landmarks.js'
import {Vector3} from 'three'
import {lens} from './view.js'
import {TerrainProbe,interpolateElevation,sceneHeight} from './clearance.js'
import {Atmosphere} from './atmosphere.js'
import {Aircraft} from './aircraft.js'
import {clamp,diff,ease} from './motion.js'
import {GroundView,updateDetail,terrainSamples} from './streaming.js'
import {MiB,tileTarget} from './scenery-memory.js'
import {GlobePass,drawFromMemory} from './tile-activity.js'
import {OverheadView} from './overhead.js'
import {ReplayFrames} from './render-demand.js'
import {photoHost,normalSlots,wantsBurst,drawWithBurst} from './visible-requests.js'
const $=id=>document.getElementById(id)
const deg=Math.PI/180
let cesiumLoader
export function prepareCesium(){
 if(!cesiumLoader)cesiumLoader=new Promise((resolve,reject)=>{
  if(!document.querySelector('link[href="/cesium/Widgets/widgets.css"]')){
   const style=document.createElement('link')
   style.rel='stylesheet'
   style.href='/cesium/Widgets/widgets.css'
   document.head.prepend(style)
  }
  window.CESIUM_BASE_URL='/cesium/'
  const script=document.createElement('script')
  script.src='/cesium/Cesium.js'
  script.onload=()=>resolve(window.Cesium)
  script.onerror=()=>{cesiumLoader=null;reject(Error('Cesium is unavailable'))}
  document.head.appendChild(script)
 })
 return cesiumLoader
}

export class FlightWorld extends FlightView{
 constructor(config,notice,library,flight){
  super(config,notice,library,'cesium',ReplayFrames)
  this.mode='photo'
  this.interrupted=flight.interrupted
 }
 revealGround(){
  if(this.gate){
   this.scene.primitives.remove(this.gate)
   this.gate=null
   this.scene.primitives.add(this.photo)
   this.recentViews.reset()
  }
  if(this.atmo)this.atmo.stage.enabled=true
  if(this.scene)this.scene.skyAtmosphere.show=true
 }
 async init(){
  if(this.widget)return
  const C=this.C=await prepareCesium()
  if(this.widget||this.disposed)return
  if(!this.config.ion)throw Error('Set the local Cesium ion token to enable 3D')
  C.Ion.defaultAccessToken=this.config.ion
  // Compare the priorities of a full batch before sending tile requests.
  C.RequestScheduler.requestsByServer[photoHost]=normalSlots
  C.RequestScheduler.priorityHeapLength=normalSlots
  const widget=this.widget=new C.CesiumWidget('earth',{
   baseLayer:false,creditContainer:$('credits'),useDefaultRenderLoop:false,
   shouldAnimate:false,scene3DOnly:true,showRenderLoopErrors:false,maximumRenderTimeChange:Infinity,
   // The terrain and buildings are opaque. Clouds, water and traffic
   // are composited in our depth-aware stage, the exterior in Three.js.
   orderIndependentTranslucency:false,useBrowserRecommendedResolution:true,msaaSamples:4,
   contextOptions:{webgl:{alpha:false,powerPreference:'high-performance'}}
  })
  const scene=this.scene=widget.scene
  scene.screenSpaceCameraController.enableInputs=false
  // Picking the aircraft uses its Three.js geometry. The runway probe
  // intersects visible meshes directly and needs no screen depth copy.
  scene.useDepthPicking=false
  // Count selections on actual renders only. An idle update should leave
  // the diagnostics and credits for the displayed frame intact.
  scene.preRender.addEventListener(()=>this.activity?.begin(this.overview?.active))
  scene.postRender.addEventListener(()=>this.activity?.end(this.overview?.stats.draws))
  scene.renderError.addEventListener(()=>this.notice('3D rendering interrupted. Return to the map and try again.'))
  scene.globe.baseColor=C.Color.fromCssColorString('#345870')
  scene.globe.showGroundAtmosphere=true
  scene.globe.depthTestAgainstTerrain=true
  scene.globe.maximumScreenSpaceError=1.5
  // Room for both views and their shared parent tiles on city approaches.
  scene.globe.tileCacheSize=720
  scene.skyAtmosphere.show=true
  scene.skyAtmosphere.dynamicLighting=C.DynamicAtmosphereLightingType.NONE
  scene.fog.enabled=true
  scene.fog.density=.00014
  scene.fog.minimumBrightness=.95
  scene.sun.show=false
  scene.moon.show=false
  scene.highDynamicRange=false
  scene.postProcessStages.fxaa.enabled=true
  this.aircraft=new Aircraft($('airframe'))
  for(const canvas of [scene.canvas,$('airframe')]){
   canvas.addEventListener('webglcontextlost',this.interrupted,{signal:this.listeners.signal})
  }
  this.nearby=new NearbyTraffic(this,this.library)
  this.atmo=new Atmosphere(C,scene,this.nearby.uniforms)
  this.names=new TerrainLabels(this)
  this.probe=new TerrainProbe(C,()=>this.groundProvider())
  try{this.overview=scene.primitives.add(new OverheadView(this))}
  catch{$('showOverview').checked=false;$('showOverview').disabled=true}
  if(this.globeOnly&&this.overview){
   // The test is temporary. Keep the saved globe preference unchanged.
   this.overview.toggle.checked=true
   this.overview.restore.hidden=true
   this.atmo.stage.enabled=false
   scene.skyAtmosphere.show=false
  }
  this.size()
 }
 labelPosition({lat,lon,z}){return this.C.Cartesian3.fromDegrees(lon,lat,z)}
 async labelHeights(points,signal){
  const C=this.C,provider=await this.groundProvider()
  signal.throwIfAborted()
  const locations=points.map(({lat,lon})=>C.Cartographic.fromDegrees(lon,lat))
  return (await C.sampleTerrainMostDetailed(provider,locations)).map(p=>p.height)
 }
 labelProjection(){
  const {C,scene:{camera}}=this
  return C.Matrix4.multiply(camera.frustum.projectionMatrix,camera.viewMatrix,new C.Matrix4())
 }
 groundProvider(){
  this.dem??=this.C.createWorldTerrainAsync({requestVertexNormals:true}).catch(e=>{this.dem=null;throw e})
  return this.dem
 }
 async scenery(mode,reason){
  await this.init()
  const C=this.C,s=this.scene
  const seq=++this.seq
  const opts={showCreditsOnScreen:true,maximumScreenSpaceError:7.5,dynamicScreenSpaceError:true,
   // At low altitude the tileset fills most of the view. Spend resolution on
   // nearby streets and terrain before refining the distant, hazy horizon.
   dynamicScreenSpaceErrorHeightFalloff:.98,dynamicScreenSpaceErrorDensity:.00034,dynamicScreenSpaceErrorFactor:74,
   // A tracking camera never comes to rest. The default 200ms idle wait can
   // leave side tiles undersampled throughout the entire approach.
   foveatedTimeDelay:0,foveatedConeSize:.58,cullRequestsWhileMovingMultiplier:3,
   progressiveResolutionHeightFraction:.48,cacheBytes:tileTarget(this.tileBudget,Infinity),maximumCacheOverflowBytes:(this.tileBudget.overflow??384)*MiB,enableCollision:false,
   // Keep the parent visible until a complete set of children can replace it.
   // Mixing them left sky-coloured grids across the ground on zoomed orbits.
   // The flight and overhead cameras share this setting for the whole flight.
   skipLevelOfDetail:false}
  if(mode==='photo'){
   if(!this.photo){
    this.photoPromise??=C.createGooglePhotorealistic3DTileset({onlyUsingWithGoogleGeocoder:true},opts).then(t=>{
     if(this.disposed){t.destroy();return}
     t.show=false;t.tileFailed.addEventListener(()=>this.failedTiles=(this.failedTiles??0)+1)
     t.tileLoad.addEventListener(tile=>{
      this.activity?.loaded(tile)
      if(this.overview?.active)this.globePressure.load(tile,performance.now())
     })
     t.tileVisible.addEventListener(tile=>{
      this.entrance?.observe(tile)
      const o=this.overview
      if(o)o.reuse.seen(tile,o.rendering)
      this.activity?.visible(tile,o?.rendering,(o?.stats.draws||0)+1)
     })
     t.tileUnload.addEventListener(tile=>{
      this.overview?.reuse.evict(tile)
      if(this.overview?.active)this.globePressure.unload(tile,performance.now())
      this.activity?.unload(tile)
     })
     this.photo=t
     if(this.globeOnly)this.gate=s.primitives.add(new GlobePass(t))
     else s.primitives.add(t)
     return this.photo
    }).catch(e=>{this.photoPromise=null;throw e})
    await this.photoPromise
   }
  }else if(!this.terrain){
   this.terrainPromise??=Promise.all([this.groundProvider(),C.createOsmBuildingsAsync({maximumScreenSpaceError:6})]).then(([t,b])=>{
    if(this.disposed){b.destroy();return}
    this.terrain=t
    b.show=false
    b.tileVisible.addEventListener(tile=>{
     const o=this.overview
     if(o)o.reuse.seen(tile,o.rendering)
    })
    b.tileUnload.addEventListener(tile=>this.overview?.reuse.evict(tile))
    this.buildings=s.primitives.add(b)
    this.imagery=s.imageryLayers.addImageryProvider(new C.UrlTemplateImageryProvider({
     url:'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
     maximumLevel:17,credit:new C.Credit('Esri, Maxar, Earthstar Geographics, GIS User Community',true)
    }))
    s.setTerrain(new C.Terrain(Promise.resolve(t)))
   }).catch(e=>{this.terrainPromise=null;throw e})
   await this.terrainPromise
  }
  if(seq!==this.seq)return
  this.mode=mode
  this.onScenery?.(mode,reason)
  this.recentViews.reset()
  s.globe.show=mode==='terrain'
  if(this.imagery)this.imagery.show=mode==='terrain'
  if(this.photo)this.photo.show=mode==='photo'
  if(this.buildings)this.buildings.show=mode==='terrain'
  this.ready=true
 }
 cancel(){
  this.ticket++;this.seq++;this.ready=false
  this.last=null;this.entrance=null
  this.replayFrames.reset()
  this.wheel.reset();this.panning=false
  this.clearFocus(true)
  this.atmo?.stop()
  this.names?.clear()
  this.nearby?.clear()
  this.overview?.hide()
  this.overview?.reuse.reset()
  this.recentViews.reset()
  this.globePressure.reset()
  this.probe?.clear()
  this.aircraft?.clear()
 }
 async prepare(sample,valid,minimal){
  if(this.globeOnly)return
  // Let Cesium refine the actual target beneath the opaque, moving 2D layer.
  // Never fade away from a usable map into an uninitialized WebGL canvas.
  const start=performance.now()
  let frames=0
  const entry=this.entrance=new GroundView(this.C)
  while(valid()&&this.ready){
   const flight=sample()
   this.draw(flight,minimal?1:0)
   frames++
   const ms=performance.now()-start
   const loaded=this.mode==='photo'?entry.ready(this.photo.tilesLoaded,ms):this.scene.globe.tilesLoaded
   if(frames>=3&&(loaded||ms>7300))break
   await new Promise(resolve=>requestAnimationFrame(resolve))
  }
  if(this.entrance===entry)this.entrance=null
 }
 draw(f,progress=1,moving=false,paused=false){
  if(!this.ready||progress!==0&&(!this.aircraft.body||this.aircraft.preparing))return
  const {C,scene:s,aircraft:plane,cam:c}=this
  const now=performance.now(),dt=clamp((now-this.newFrame)/1000,.001,.2)
  this.newFrame=now
  const alpha=1-Math.exp(-11*dt)
  if(Math.abs(diff(c.a,this.target.a))>1.3||Math.abs(c.e-this.target.e)>1.3)this.turnTime=now
  c.a+=diff(c.a,this.target.a)*alpha;c.e+=(this.target.e-c.e)*alpha;c.z+=(this.target.z-c.z)*alpha
  // End the numerical tail of camera easing, including when returning
  // to an exact zero where multiplying by a fraction never quite lands.
  if(Math.abs(diff(c.a,this.target.a))<1e-8)c.a=this.target.a
  if(Math.abs(c.e-this.target.e)<1e-8)c.e=this.target.e
  if(Math.abs(c.z-this.target.z)<1e-11)c.z=this.target.z
  const ratio=this.width/this.height
  const endFov=ratio<1?47:33
  const span=plane.span||1
  const optics=lens(c.z)
  const range=span/(2*Math.tan(endFov*deg/2)*Math.min(.97,ratio*.72))*optics.radius
  const t=ease(progress)
  this.probe.request(f,this.atmo.base*1000)
  const surface=interpolateElevation(this.probe.surface,f)??(this.terrain&&this.scene.globe.getHeight(C.Cartographic.fromDegrees(f.lon,f.lat)))
  // Runway elevation is MSL. Convert to the terrain's ellipsoid datum
  // before using it as a temporary floor over an aligned runway.
  const terrain=Number.isFinite(surface)?surface:f.runway?.along>=0&&Number.isFinite(f.runway.elevation)&&Number.isFinite(f.undulation)?
   f.runway.elevation*.3048+f.undulation:undefined
  const tiles=this.mode==='photo'&&!this.entrance&&!this.globeOnly?this.photo:null
  const ground=this.probe.contactHeight(f,terrain,tiles,s,now)
  const {alt,agl,limited}=sceneHeight(f,ground,plane.groundOffset)
  const entry=this.transfer?.range||2720
  const above=Math.max(0,agl??alt)
  const samples=terrainSamples(this.scale,moving,this.fullEdges)
  if(s.msaaSamples!==samples)s.msaaSamples=samples
  if(!this.entrance)this.followStart??=now
  const startFov=this.transfer?clamp(2*Math.atan(this.transfer.footprint/(2*(entry+above)))/deg,1.6,58):endFov
  plane.align(f)
  const follow=ease(clamp((progress-.65)/.35,0,1))
  const targetPoint=new Vector3()
  const focus=this.focusPoint||this.wheel.point
  if(focus)targetPoint.copy(focus).multiplyScalar(follow)
  const focusBlend=1-Math.exp(-7*dt)
  this.aim.lerp(targetPoint,this.focusPoint?focusBlend:alpha)
  if(this.aim.distanceToSquared(targetPoint)<1e-18)this.aim.copy(targetPoint)
  const power=1+(this.power*optics.power-1)*follow
  this.magnification=Math.abs(this.magnification-power)<1e-10?power:
   Math.exp(Math.log(this.magnification)+(Math.log(power)-Math.log(this.magnification))*focusBlend)
  const nominal=endFov+(startFov-endFov)*(1-ease(clamp(progress*1.48,0,1)))
  const fov=2*Math.atan(Math.tan(nominal*deg/2)/this.magnification)/deg
  const distance=progress===0?entry:range*Math.pow(entry/range,1-t)
  const angles=this.approach.angles(progress,f.heading+c.a,c.e)
  const bearing=angles.bearing*deg,elev=angles.elevation*deg
  const offset=new Vector3(distance*Math.sin(bearing)*Math.cos(elev),distance*Math.sin(elev),-distance*Math.cos(bearing)*Math.cos(elev))
  if(Number.isFinite(ground))offset.y=Math.max(offset.y,ground+12-alt)
  const center=C.Cartesian3.fromDegrees(f.lon,f.lat,alt)
  const frame=C.Transforms.eastNorthUpToFixedFrame(center)
  const dest=C.Matrix4.multiplyByPoint(frame,new C.Cartesian3(offset.x,-offset.z,offset.y),new C.Cartesian3())
  const aim=this.aim.clone().applyQuaternion(plane.pivot.quaternion)
  const look=C.Matrix4.multiplyByPoint(frame,new C.Cartesian3(aim.x,-aim.z,aim.y),new C.Cartesian3())
  const dir=C.Cartesian3.normalize(C.Cartesian3.subtract(look,dest,new C.Cartesian3()),new C.Cartesian3())
  const normal=C.Ellipsoid.WGS84.geodeticSurfaceNormal(center,new C.Cartesian3())
  const right=C.Cartesian3.normalize(C.Cartesian3.cross(dir,normal,new C.Cartesian3()),new C.Cartesian3())
  const up=C.Cartesian3.cross(right,dir,new C.Cartesian3())
  s.camera.setView({destination:dest,orientation:{direction:dir,up}})
  s.camera.frustum.fov=ratio>1?2*Math.atan(Math.tan(fov*deg/2)*ratio):fov*deg
  s.camera.frustum.near=.5
  let familiar=0
  if(this.photo&&this.mode==='photo'){
   const age=(now-(this.followStart??now))/1000,turnAge=(now-this.turnTime)/1000
   if(!this.globeOnly&&progress===1&&age>4.9&&above<1720)familiar=this.recentViews.overlap(s.camera,above,now,turnAge)
   this.globePressure.update(now,this.photo,this.tileBudget,this.overview?.active&&!this.activity?.hold,center,this.overview?.span)
   const wide=this.overview?.active&&this.overview.radiusScale>1
   const budget=tileTarget(this.tileBudget,Math.min(turnAge,(now-this.globePressure.boost)/1000),(now-this.recentViews.orbit)/1000,wide)
   if(this.photo.cacheBytes!==budget)this.photo.cacheBytes=budget
   updateDetail(this.photo,above,this.height,this.entrance?0:progress,moving,age,c.e,turnAge,familiar)
  }
  if(this.buildings)this.buildings.show=this.mode==='terrain'&&alt<5800
  const lighting=this.atmo.update(frame,f,alt,offset,this.replay?f.at:Date.now())
  const clock=this.replay?f.at:now
  const frozen=paused&&this.replay&&progress===1&&!this.entrance&&!this.globeOnly
  if(!frozen)this.replayFrames.reset()
  const exterior=!frozen||this.replayFrames.drawExterior(plane,clock,agl,offset,aim,fov,lighting)
  if(plane.body&&!plane.preparing){
   if(exterior)plane.illuminate(lighting,clock)
   if(!this.globeOnly){
    if(exterior)plane.draw(f,offset,fov,agl,aim,clock)
    if(!this.entrance)this.atmo.shadow.update(plane,offset,lighting,agl)
   }
  }
  const contacts=this.globeOnly?[]:this.nearby.update(f,frame,clock,progress)
  this.overview?.follow(f,frame,above,alt-above,progress)
  if(this.mode==='photo')this.entrance?.begin(s.camera,this.width,this.height)
  s.requestRenderMode=frozen&&!this.replayFrames.drawGround(this,clock,exterior)
  // A true pause has no pending work. Check Cesium's event queue at
  // low frequency until a camera, tile, lighting or UI change wakes it.
  if(!s.requestRenderMode||now-this.checkedAt>=250){
   this.checkedAt=now
   const tracking=tiles&&progress===1
   const remaining=Math.max(Math.abs(diff(c.a,this.target.a)),Math.abs(c.e-this.target.e))
   const crossing=tracking&&this.turnWindow.crossing(now,remaining,familiar)
   const steady=tracking&&now-this.turnTime>170&&Math.abs(c.z/this.target.z-1)<.01
   if(crossing||(this.activity?.hold&&this.mode==='photo'))drawFromMemory(C.RequestScheduler,this.widget)
   else if(wantsBurst(tiles,this.overview,steady,dt)&&this.canBurst())drawWithBurst(C.RequestScheduler,this.widget)
   else this.widget.render()
  }
  if(this.mode==='terrain'&&s.globe.show)this.overview?.observeGround(false)
  const apparent=span*this.height/(2*distance*Math.tan(fov*deg/2))
  this.last={apparent,angle:f.track-bearing/deg+180,distance,alt,ground,agl,limited,cameraHeight:alt+offset.y,progress,mode:this.mode}
  if(!this.globeOnly)this.names.update(f,this.last,contacts)
 }
}
