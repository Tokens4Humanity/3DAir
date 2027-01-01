import {WheelAim,panAnchor} from './zoom.js'
import {orbitDelta,arrowDelta} from './drag.js'
import {NearbyTraffic} from './nearby.js'
import {TerrainLabels} from './landmarks.js'
import {PerspectiveCamera,Vector3} from 'three'
import {localFrame,viewInSpace} from './earth/geodesy.js'
import {OpenSurface} from './earth/open.js'
import {EarthRenderer} from './earth/composite.js'
import {releaseGraphics} from './earth/graphics.js'
import {Credits} from './earth/credits.js'
import {presets,lens,detailLimit,maxZoom} from './view.js'
import {EarthService} from './earth/service.js'
import {TerrainProbe,interpolateElevation,sceneHeight,groundLevel} from './clearance.js'
import {Atmosphere} from './atmosphere.js'
import {Aircraft} from './aircraft.js'
import {compileTarget} from './aircraft-programs.js'
import {loadExterior} from './model-options.js'
import {clamp,diff,ease} from './motion.js'
import {GroundView,Approach,updateDetail,terrainSamples} from './streaming.js'
import {GlobePressure,MiB,RecentViews,sceneryBudget,tileTarget} from './scenery-memory.js'
import {OverheadView} from './overhead.js'
import {ReplayFrames} from './render-demand.js'
import {FlightRecovery} from './flight-recovery.js'
import {TurnWindow,burstCapable,wantsBurst} from './visible-requests.js'
const $=id=>document.getElementById(id)
const deg=Math.PI/180
export class FlightWorld{
 constructor(config,notice,library,flight){
  this.recovery=new FlightRecovery(flight)
  this.library=library
  this.config=config
  this.notice=notice
  this.cam={a:-56,e:11,z:1}
  this.target={...this.cam}
  this.aim=new Vector3();this.wheel=new WheelAim()
  this.power=1;this.magnification=1
  this.seq=0;this.ticket=0
  this.quality=true
  this.fullEdges=false
  try{this.fullEdges=localStorage.getItem('3dair.edges')==='4'}catch{}
  $('edges').value=this.fullEdges?'4':'auto'
  $('edges').onchange=e=>{
   this.fullEdges=e.target.value==='4'
   try{localStorage.setItem('3dair.edges',e.target.value)}catch{}
  }
  this.mode='terrain'
  this.detail={}
  $('sceneryChoice').hidden=!config.googleKey
  const fine=matchMedia('(pointer: fine)').matches
  this.tileBudget=sceneryBudget(navigator.deviceMemory,navigator.hardwareConcurrency,fine)
  // A flight may switch networks. Consult the current data-saving hints
  // only when the visible queue has enough work for an extra batch.
  this.canBurst=()=>burstCapable(navigator.deviceMemory,navigator.hardwareConcurrency,fine,navigator.connection)
  this.turnWindow=new TurnWindow()
  this.replayFrames=new ReplayFrames()
  this.recentViews=new RecentViews()
  this.globePressure=new GlobePressure()
  this.newFrame=0
  this.resized=()=>{if(this.scene)this.size()}
  window.addEventListener('resize',this.resized)
  this.controls()
 }
 get globeOnly(){return this.activity?.phase==='globe'}
 get lost(){return !!this.contextLost||!!this.recovery.pending}
 revealGround(){
  this.replayFrames.reset()
  this.recentViews.reset()
 }
 async init(){
  if(this.scene)return
  this.aircraft=new Aircraft($('airframe'))
  this.camera=new PerspectiveCamera(33,1,.5,240000)
  this.service=new EarthService()
  this.nearby=new NearbyTraffic(this,this.library)
  this.atmo=new Atmosphere(this.nearby.uniforms)
  this.scene=new EarthRenderer(this.aircraft.renderer,this.atmo)
  this.credits=new Credits($('credits'))
  this.names=new TerrainLabels(this)
  this.probe=new TerrainProbe(this.service)
  try{this.overview=new OverheadView(this)}
  catch{$('showOverview').checked=false;$('showOverview').disabled=true}
  this.scene.canvas.addEventListener('webglcontextlost',event=>{
   event.preventDefault()
   this.contextLost=true
   try{
    this.suspend()
    releaseGraphics(this)
   }catch{
    this.recovery.cancel()
    this.recovery.interrupted()
    return
   }
   this.recovery.lose()
   if(this.recovery.pending)this.notice('Graphics paused. Waiting for the GPU.',0)
  })
  this.scene.canvas.addEventListener('webglcontextrestored',async()=>{
   this.contextLost=false
   const ready=await this.recovery.restore(()=>{
    if(this.overview)this.overview.captured=0
    this.replayFrames.reset()
    this.size()
    return this.prepareAircraft()
   })
   if(ready)this.notice('')
  })
  this.size()
 }
 suspend(){
  this.surface?.suspend()
  this.probe?.suspend()
  this.atmo?.night.stop()
  this.atmo?.water.stop()
  this.replayFrames.reset()
 }
 async scenery(mode){
  await this.init()
  const seq=++this.seq
  if(!this.config.googleKey)mode='terrain'
  const events={
   overflow:(this.tileBudget.overflow??384)*MiB,
   loaded:tile=>{
    this.activity?.loaded(tile)
    if(this.overview?.active)this.globePressure.load(tile,performance.now())
   },
   unloaded:tile=>{
    this.overview?.reuse.evict(tile)
    if(this.overview?.active)this.globePressure.unload(tile,performance.now())
    this.activity?.unload(tile)
   },
   unavailable:()=>{
    if(this.seq!==seq)return
    this.notice('Photographic tiles unavailable. Showing open terrain.')
    this.scenery('terrain')
   }
  }
  const create=mode==='photo'?(await import('./earth/google.js')).googleSurface:null
  if(this.seq!==seq)return
  const next=create?create(this.config.googleKey,events):new OpenSurface(this.service,events)
  this.surface?.dispose()
  this.surface=next
  this.mode=mode
  $('scenery').checked=mode==='photo'
  this.overview?.hide()
  this.overview?.reuse.reset()
  this.recentViews.reset()
  this.globePressure.reset()
  this.replayFrames.reset()
  this.ready=true
 }
 size(){
  const w=$('world').clientWidth,h=$('world').clientHeight
  if(!w||!h)return
  this.width=w;this.height=h
  this.replayFrames.reset()
  // Restrict total drawing area to UHD, including high-DPI screens.
  const scale=this.quality?Math.min(2.5,Math.sqrt(8294400/(w*h))):1
  this.scale=scale
  this.aircraft.resize(w,h,scale)
  this.overview?.resize()
 }
 cancel(){
  this.recovery.cancel()
  this.ticket++;this.seq++;this.ready=false
  this.last=null;this.entrance=null
  this.replayFrames.reset()
  this.wheel.reset();this.panning=false
  this.clearFocus(true)
  this.atmo?.stop()
  this.surface?.dispose();this.surface=null
  this.service?.dispose()
  this.scene?.release()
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
  // Refine the actual target beneath the opaque, moving 2D layer.
  // Never fade away from a usable map into an uninitialized WebGL canvas.
  const start=performance.now()
  let frames=0
  const entry=this.entrance=new GroundView()
  while(valid()&&this.ready){
   const flight=sample()
   this.draw(flight,minimal?1:0)
   frames++
   const ms=performance.now()-start
   const loaded=entry.ready(this.surface.settled,ms)
   if(frames>=3&&(loaded||ms>7300))break
   await new Promise(resolve=>requestAnimationFrame(resolve))
  }
  if(this.entrance===entry)this.entrance=null
 }
 prepareAircraft(){
  const {aircraft:air,overview,atmo:{shadow}}=this
  return air.prepare({compile(){
   air.prepareSky()
   shadow.prepare(air)
   // The main scene also contains hidden traffic with its own render pass.
   air.renderer.compile(air.pivot,air.camera,air.scene)
   if(overview?.toggle.checked){
    const {target,camera}=overview.marker
    compileTarget(air.renderer,target,air.pivot,camera,air.scene)
   }
  }})
 }
 async load(f,id,transfer,initial,{sample,valid,minimal,onModel}){
  this.transfer=transfer
  this.approach=new Approach()
  this.followStart=undefined
  this.turnTime=-Infinity
  this.turnWindow.reset()
  const ticket=++this.ticket
  await this.init()
  if(ticket!==this.ticket)return false
  if(this.contextLost)throw Error('WebGL context lost')
  this.pose('front',true)
  this.overview?.setRadiusScale(initial?.globeScale)
  if(this.globeOnly&&this.overview){
   this.overview.toggle.checked=true
   this.overview.restore.hidden=true
  }
  this.nearby.enabled=$('nearby').checked=initial?.nearby??$('nearby').checked
  this.names.enabled=$('names3d').checked=initial?.names??$('names3d').checked
  if(initial){
   this.cam={...initial.cam};this.target={...initial.cam}
   this.atmo.enabled=$('clouds').checked=initial.clouds
   this.atmo.water.enabled=$('water').checked=initial.water
   this.atmo.lighting=$('lighting').value=initial.lighting
   this.mode=initial.scenery
  }
  this.probe.clear();this.probe.request(f)
  this.atmo.load(f,true,this.replay)
  this.ready=false
  const aircraft=loadExterior(this.aircraft,f,id,this.library,valid).then(async chosen=>{
   if(!chosen||!valid())return false
   if(initial&&!initial.paint)this.aircraft.toggle(false)
   const ready=await this.prepareAircraft()
   if(!valid()||ticket!==this.ticket)return false
   if(!ready)throw Error('WebGL context lost')
   onModel?.(chosen)
   return true
  })
  const scenery=this.scenery(this.mode).catch(async e=>{
   if(ticket!==this.ticket||this.mode!=='photo')throw e
   this.notice('Photoreal tiles unavailable. Showing open terrain.')
   return this.scenery('terrain')
  })
  // The georeferenced overhead camera is independent of the model. Start
  // rendering it as soon as the tileset opens, even on a slow mesh load.
  const ground=scenery.then(()=>{
   if(valid()&&!minimal)return this.prepare(sample,valid,false)
  })
  const [ok]=await Promise.all([aircraft,ground])
  if(ok&&ticket===this.ticket&&initial){
   this.wheel.restore(initial.anchor,this.aircraft.span)
   if(initial.focus&&Math.hypot(...initial.focus)<this.aircraft.span*.76){
    this.focusPoint=new Vector3(...initial.focus)
    this.power=initial.power
    $('inspectTitle').textContent='Show whole aircraft';$('inspect').setAttribute('aria-pressed','true')
   }
  }
  if(ok&&valid()&&minimal)await this.prepare(sample,valid,true)
  return ok&&ticket===this.ticket
 }
 clearFocus(snap=false){
  this.focusPoint=null;this.power=1;this.picking=false
  $('orbit').classList.remove('select-detail')
  $('inspectTitle').textContent='Inspect exterior'
  $('inspect').setAttribute('aria-pressed','false')
  if(snap){this.aim.set(0,0,0);this.magnification=1}
 }
 inspect(){
  if(this.focusPoint||this.picking){
   if(this.focusPoint){this.target.z=Math.max(1,this.target.z);this.wheel.reset()}
   this.clearFocus();this.notice('');return
  }
  this.picking=true
  $('orbit').classList.add('select-detail')
  $('inspectTitle').textContent='Cancel inspection'
  $('inspect').setAttribute('aria-pressed','true')
  this.notice('Pick a point on the aircraft',4500)
 }
 chooseDetail(x,y){
  const spot=this.aircraft.pick(x/this.width*2-1,1-y/this.height*2)
  if(!spot){this.notice('Pick a point on the aircraft');return}
  this.picking=false;this.focusPoint=spot;this.power=Math.min(6,detailLimit(this.target.z))
  $('orbit').classList.remove('select-detail')
  $('inspectTitle').textContent='Show whole aircraft'
  this.notice(matchMedia('(pointer:coarse)').matches?'Pinch to zoom · Tap the camera for other views':'Scroll to zoom · Shift-drag to pan · Double-click to reset',3300)
 }
 pose(name,snap=false){
  this.wheel.reset()
  this.clearFocus(snap)
  const [a,e,z]=presets[name]
  this.target={a,e,z}
  if(snap)this.cam={...this.target}
 }
 controls(){
  const el=$('orbit')
  const fingers=new Map()
  const gap=()=>{const [a,b]=[...fingers.values()];return Math.hypot(a.x-b.x,a.y-b.y)}
  const zoom=(factor,mouse)=>{
   if(this.focusPoint){
    this.power=clamp(this.power/factor,1,detailLimit(this.target.z))
    if(this.power===1&&factor>1){
     this.wheel.reset()
     if(this.target.z<1)this.wheel.point=this.focusPoint
     this.clearFocus()
    }
   }else{
    const before=this.target.z
    this.target.z=clamp(before*factor,1/maxZoom,7)
    this.wheel.adjust(this.aircraft,1/before,1/this.target.z,mouse)
   }
  }
  const rotate=(a,e)=>{this.target.a+=a*.32;this.target.e=clamp(this.target.e+e*.22,-32,88)}
  let first
  el.addEventListener('pointerdown',e=>{
   el.setPointerCapture(e.pointerId);fingers.set(e.pointerId,e)
   this.panning=!!(e.pointerType==='mouse'&&e.shiftKey&&fingers.size===1&&!this.picking&&(this.focusPoint||this.target.z<1))
   first=fingers.size===1&&!this.panning?[e.clientX,e.clientY]:null
  })
  el.addEventListener('pointerup',e=>{
   if(!this.picking||!first||Math.hypot(e.clientX-first[0],e.clientY-first[1])>5)return
   this.chooseDetail(e.clientX,e.clientY)
  })
  el.addEventListener('pointermove',e=>{
   const last=fingers.get(e.pointerId);if(!last)return
   if(fingers.size>1){let g=gap();fingers.set(e.pointerId,e);if(g>0&&gap()>0)zoom(g/gap())}
   else if(this.panning){
    const anchor=panAnchor(this.aircraft,this.focusPoint||this.wheel.point,e.x-last.x,e.y-last.y,this.height)
    this.wheel.time=-Infinity
    if(this.focusPoint)this.focusPoint=anchor
    else this.wheel.point=anchor
    this.aim.copy(anchor);fingers.set(e.pointerId,e)
   }else{rotate(...orbitDelta(e.x-last.x,e.y-last.y,e.pointerType));fingers.set(e.pointerId,e)}
  })
  for(let event of ['pointerup','pointercancel','lostpointercapture'])el.addEventListener(event,e=>{if(fingers.delete(e.pointerId))this.panning=false})
  el.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(clamp(e.deltaY*(e.deltaMode===1?12:e.deltaMode===2?this.height:1)*.0012,-.25,.25)),e)},{passive:false})
  el.addEventListener('keydown',e=>{
   const direction=arrowDelta(e.key)
   if(direction){e.preventDefault();rotate(direction[0]*28,direction[1]*30);return}
   const actions={'+':()=>zoom(.88),'=':()=>zoom(.88),'-':()=>zoom(1.13)}
   if(actions[e.key]){e.preventDefault();actions[e.key]()}
  })
  el.addEventListener('dblclick',()=>{this.pose('front');this.notice('')})
 }
 draw(f,progress=1,moving=false,paused=false){
  const {scene:s,aircraft:plane,cam:c,surface:layer,overview:o}=this
  const showAircraft=plane.body&&!plane.preparing
  if(!this.ready||this.lost||document.hidden||progress!==0&&!showAircraft)return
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
  const surface=interpolateElevation(this.probe.surface,f)??this.surface?.sample?.(f)
  const ground=this.probe.contactHeight(f,groundLevel(f,surface),this.surface,now)
  const {alt,agl,limited}=sceneHeight(f,ground,plane.groundOffset)
  const entry=this.transfer?.range||2720
  const above=Math.max(0,agl??alt)
  const samples=terrainSamples(this.scale,moving,this.fullEdges)
  s.resize(samples)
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
  const frame=localFrame(f,alt)
  const aim=this.aim.clone().applyQuaternion(plane.pivot.quaternion)
  const camera=this.camera
  camera.position.copy(offset)
  camera.lookAt(aim)
  camera.aspect=ratio
  camera.fov=fov
  camera.far=clamp(Math.sqrt(12756000*Math.max(0,above+offset.y))+22000,60000,240000)
  camera.updateProjectionMatrix()
  const view=this.view=viewInSpace(camera,frame)
  const age=(now-(this.followStart??now))/1000,turnAge=(now-this.turnTime)/1000
  const tracking=!this.globeOnly&&progress===1
  const familiar=tracking&&age>4.9&&above<1720?this.recentViews.overlap(view,above,now,turnAge):0
  this.globePressure.update(now,layer,this.tileBudget,o?.active&&!this.activity?.hold,frame.center,o?.span)
  const wide=o?.active&&o.radiusScale>1
  const budget=tileTarget(this.tileBudget,Math.min(turnAge,(now-this.globePressure.boost)/1000),(now-this.recentViews.orbit)/1000,wide)
  updateDetail(this.detail,above,this.height,this.entrance?0:progress,moving,age,c.e,turnAge,familiar)
  const lighting=this.atmo.update(f,alt,offset,this.replay?f.at:Date.now())
  const clock=this.replay?f.at:now
  const frozen=paused&&this.replay&&progress===1&&!this.entrance
  if(!frozen)this.replayFrames.reset()
  const exterior=!frozen||this.replayFrames.drawExterior(plane,clock,agl,offset,aim,fov,lighting)
  if(showAircraft){
   if(exterior){
    plane.illuminate(lighting,clock)
    plane.animate(f,agl,clock,lighting.day)
   }
   if(!this.globeOnly&&!this.entrance)this.atmo.shadow.update(plane,offset,lighting,agl)
  }
  o?.follow(f,frame,above,alt-above,progress)
  s.requestRenderMode=frozen&&!this.replayFrames.drawGround(this,clock,exterior,now)
  if(!s.requestRenderMode){
   const remaining=Math.max(Math.abs(diff(c.a,this.target.a)),Math.abs(c.e-this.target.e))
   const crossing=tracking&&this.turnWindow.crossing(now,remaining,familiar)
   const steady=tracking&&now-this.turnTime>170&&Math.abs(c.z/this.target.z-1)<.01
   layer.update({frame,view:this.globeOnly?null:view,inset:o?.active?o.view:null,
    height:this.height,ground:alt-above,agl:above,radius:o?.radius,detail:o?.detail,
    scale:o?.radiusScale,budget,progress,now,hold:crossing||!!this.activity?.hold,
    quality:this.detail,high:this.quality,burst:wantsBurst(layer,o,steady,dt)&&this.canBurst()})
   this.activity?.begin(o?.active)
   this.entrance?.begin(view)
   for(const tile of layer.selection){
    this.entrance?.observe(tile)
    o?.reuse.seen(tile,false)
    this.activity?.visible(tile,false,0)
   }
   o?.prepare(layer)
   if(showAircraft&&!this.globeOnly){
    plane.camera.fov=fov
    plane.camera.position.copy(offset)
    plane.camera.lookAt(aim)
    plane.camera.updateProjectionMatrix()
   }
   this.contacts=this.globeOnly?[]:this.nearby.update(f,frame,clock,progress)
   s.draw(layer,this.globeOnly?null:view,o,alt,()=>{
    if(showAircraft)plane.render(offset,fov,aim)
   })
   if(o?.active&&o.redraw)for(const tile of o.visible){
    o.reuse.seen(tile,true)
    this.activity?.visible(tile,true,o.stats.draws)
   }
   this.activity?.end(o?.stats.draws)
   this.credits.update(layer,this.atmo)
  }
  const apparent=span*this.height/(2*distance*Math.tan(fov*deg/2))
  this.last={apparent,angle:f.track-bearing/deg+180,distance,alt,ground,agl,limited,cameraHeight:alt+offset.y,progress,mode:this.mode}
  if(!this.globeOnly)this.names.update(f,this.last,this.contacts)
 }
}
