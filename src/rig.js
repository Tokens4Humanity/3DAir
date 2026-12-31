// Exterior animation for the compact LiveSFO format, GPL-2.0-or-later.
// Local X points starboard, Y up, Z aft. Positions are metres from the nose.
import * as T from 'three'
import {noseRepair} from './triple.js'
import {lowerBody} from './belly-finish.js'
import {clamp,ease,displayedAltitude} from './motion.js'
import {beamPower,crjReflector,exteriorLights,finProjection,logoPower} from './exterior-lights.js'
const radians=Math.PI/180
// FlightGear tables can run down from the extended stop, e.g. Dash 8 doors.
// Read the pairs in their native direction without mutating shared metadata.
function interpolate(points,v,smooth){
 if(!points?.length)return v
 const reverse=points[0]>points.at(-2)
 if(reverse?v>=points[0]:v<=points[0])return points[1]
 for(let i=2;i<points.length;i+=2){
  if(reverse?v<points[i]:v>points[i])continue
  const t=(v-points[i-2])/(points[i]-points[i-2]||1)
  // Only soften starts/stops, never slow down at every intermediate key.
  const start=i===2||points[i-3]===points[i-1],stop=i+2===points.length||points[i+1]===points[i+3]
  return points[i-1]+(smooth&&start&&stop?ease(t):t)*(points[i+1]-points[i-1])
 }
 return points.at(-1)
}
export function motionValue(m,state,phase,manual=false){
 if(m.t==='s')return phase*(m.d||1)
 let v=state[m.c]||0
 if(m.door)v=Math.pow(Math.max(0,Math.sin(Math.PI*state.gear)),.65)
 if(m.c==='slats')v=Math.min(1,state.flaps*2.5)
 if(m.deg)v*=35
 if(manual&&m.travel){
  const [begin,end]=m.travel
  v=ease(clamp((v-begin)/(end-begin),0,1))
 }
 const amount=interpolate(m.ip,v*(m.s??1),manual&&m.c==='gear'&&!m.travel)*(m.f??1)+(m.o??0)
 return clamp(amount,m.mn??-Infinity,m.mx??Infinity)*(m.t==='r'?radians:1)
}
// Traffic reports have no gear switch. Estimate it above the local surface,
// never by comparing sea-level altitude to the approach threshold.
const ft=.3048,lowerAt=2000*ft,raiseAbove=2300*ft,positiveClimb=300*ft
export function gearHeight(f,agl){
 if(f.onGround)return 0
 // The server only matches aligned approaches close to a real runway.
 // This remains available across a gap in the terrain tiles on short final.
 if(Number.isFinite(f.runway?.elevation)){
  const h=(displayedAltitude(f)-f.runway.elevation)*ft
  if(Number.isFinite(h))return h
 }
 return agl
}
export function configuration(f,agl,detents={},previous,climbing=f.rate>290){
 return configurationAtHeight(f,gearHeight(f,agl),detents,previous,climbing)
}
function configurationAtHeight(f,h,detents={},previous,climbing){
 if(f.onGround)return {gear:1,flaps:f.gs>55&&!climbing?(detents.landing??1):0}
 const speed=f.noSpeed?undefined:f.gs
 if(speed>242)return {gear:0,flaps:0}
 if(!Number.isFinite(h))return previous??{gear:0,flaps:0}
 const low=h<=positiveClimb
 // Keep a separate command through a reversal. Halfway through a stroke
 // the current angle tells us neither the direction nor the intended stop.
 const down=low||!climbing&&(previous?.gear?h<raiseAbove:
  h<=lowerAt&&(h<180||speed<=220||!Number.isFinite(speed)))
 const flaps=climbing&&h<700&&speed<207?(detents.takeoff??.3):
  down&&!climbing&&speed<200?(detents.landing??1):!climbing&&h<860&&speed<200?(detents.approach??.5):0
 return {gear:+down,flaps}
}
function flare(){
 const c=document.createElement('canvas')
 c.width=c.height=64
 const ctx=c.getContext('2d'),g=ctx.createRadialGradient(32,32,0,32,32,32)
 for(const [x,a] of [[0,1],[.12,.94],[.17,.54],[.31,.2],[.6,.045],[1,0]])g.addColorStop(x,'rgba(255,255,255,'+a+')')
 ctx.fillStyle=g;ctx.fillRect(0,0,64,64)
 return new T.CanvasTexture(c)
}
const structural=/tyre|tire|mainwheel|glass|cabin|cockpit|glaz|exhaust|titanium|intakeinterior|inner duct|chrome|fan blade|turbine|gear|window|oleo|pylon|landing|ac3dmat(?!.*(paint|fin|cowl))/i
// Standalone kinematics for exteriors with independent paint and engine rigs.
export class SurfaceRig{
 constructor(body,meta){
  this.body=body
  this.meta=meta
  this.surfaces=[]
  this.lights=[]
  const fit=finProjection(meta)
  if(fit)this.logoLamp={value:new T.Vector4(...fit,0)}
  if(meta.lights?.length){
   const sprite=flare()
   this.flare=sprite
   for(const light of exteriorLights(meta)){
    if(!['nav','strobe','beacon','landing'].includes(light.k))continue
    const mat=new T.SpriteMaterial({map:sprite,color:new T.Color(...light.col),depthWrite:false,blending:T.AdditiveBlending,toneMapped:false})
    const n=new T.Sprite(mat)
    n.position.fromArray(light.p)
    n.renderOrder=3;body.add(n)
    const lamp={...light,n}
    if(light.diameter){
     const toEye=new T.Vector3(),forward=new T.Vector3()
     n.onBeforeRender=(_,scene,camera)=>{
      toEye.setFromMatrixPosition(camera.matrixWorld).sub(forward.setFromMatrixPosition(n.matrixWorld)).normalize()
      forward.fromArray(lamp.d).transformDirection(body.matrixWorld)
      mat.opacity=beamPower(toEye.dot(forward))*lamp.power
     }
    }
    this.lights.push(lamp)
   }
  }
  this.phase=0
  this.hasGear=meta.motions.some(m=>m.c==='gear')
  this.motions=meta.motions.map(m=>({...m,axis:new T.Vector3(...m.a).normalize(),pivot:new T.Vector3(...(m.p||[0,0,0])),matrix:new T.Matrix4(),shift:new T.Vector3()}))
  body.traverse(n=>{
   if(this.logoLamp&&n.isMesh){
    const material=n.material,flag=material.userData
    if(flag.fin||flag.coating||flag.paint){
     const top=n.geometry.boundingBox?.max.y
     const {x:off,z:scale}=this.logoLamp.value
     if(flag.fin||top*scale+off>-.52)flag.logoLamp=this.logoLamp
    }
   }
   const info=n.userData
   if(info.m?.length||info.internal){
    n.updateMatrix();n.matrixAutoUpdate=false
    const list=(info.m||[]).map(i=>this.motions[i])
    this.surfaces.push({node:n,base:n.matrix.clone(),internal:info.internal,motions:list,spins:list.some(m=>m.t==='s')})
   }
  })
 }
 dispose(){
  for(const l of this.lights)l.n.material.dispose()
  this.flare?.dispose()
 }
 get gearStatus(){
  if(!this.hasGear||!this.hadGround||!this.started||!this.command)return
  if(this.state.gear<=.00001)return 'up'
  if(this.state.gear>=.99999)return 'down'
  return this.command.gear?'extending':'retracting'
 }
 resetConfiguration(){
  this.started=false
  this.hadGround=false
 }
 animate(f,agl,now,day,manual){
  const elapsed=(now-(this.last??now))/1000
  const dt=clamp(elapsed,0,.2)
  this.last=now
  this.phase=manual?manual.phase:(this.phase+(32+clamp(f.gs/20,0,22))*dt)%(Math.PI*2)
  const height=gearHeight(f,agl)
  const haveGround=Number.isFinite(height)
  const reset=!this.started||elapsed<0||!this.hadGround&&haveGround
  if(!this.started||elapsed<0)this.hadGround=false
  this.hadGround||=haveGround
  let dirty=reset
  if(reset||manual){
   this.command=undefined
   this.climbing=false
   this.climbSince=undefined
  }
  // Ignore a short vertical-rate spike during the flare. Once the aircraft
  // is climbing, a level report alone must not extend the wheels again.
  if(!manual){
   if(f.onGround||f.rate< -90||height>=raiseAbove&&f.rate<=0){
    this.climbing=false;this.climbSince=undefined
   }
   else if(f.rate>290){
    this.climbSince??=now
    if(reset||now-this.climbSince>=2500)this.climbing=true
   }else this.climbSince=undefined
  }
  const desired=manual||(this.command=configurationAtHeight(f,height,this.meta.detents,this.command,this.climbing))
  if(manual){
   dirty=dirty||this.state?.gear!==desired.gear||this.state?.flaps!==desired.flaps
   if(dirty)this.state={gear:desired.gear,flaps:desired.flaps}
   this.started=true
  }
  // A low flight opened directly, or sought in a replay, starts in the
  // appropriate pose. Keep its mutable animation values off the command.
  else if(dirty){this.state={...desired};this.started=true}
  else for(const prop of ['gear','flaps']){
   const diff=desired[prop]-this.state[prop]
   if(!diff)continue
   dirty=true
   const step=prop==='gear'?(f.onGround?1:elapsed/7):dt/12
   this.state[prop]+=Math.sign(diff)*Math.min(Math.abs(diff),step)
  }
  if(this.logoLamp)this.logoLamp.value.w=logoPower(day,manual?1:this.state.flaps)
  const approach=height<2500
  if(this.wingLight)this.wingLight.value=manual?(1-day)*T.MathUtils.smoothstep(this.state.gear,.79,.99):+approach
  const clock=now%1180
  for(const l of this.lights){
   const n=l.n,k=l.k
   if(manual){n.visible=false;continue}
   n.visible=k==='nav'||k==='beacon'&&clock>680&&clock<770||k==='strobe'&&(clock<41||clock>115&&clock<158)||k==='landing'&&approach&&(!l.gearOnly||this.state.gear>=.999)
   if(!n.visible)continue
   if(l.diameter){
    l.power=(1-.17*day)*(l.gearOnly?1:.63)
    n.scale.setScalar(l.diameter*(8-1.6*day))
    continue
   }
   n.material.opacity=k==='nav'?.89-.34*day:1
   n.scale.setScalar((k==='nav'?.64:k==='beacon'?.84:1.55)*(1.55-.55*day))
  }
  for(const m of this.motions){
   if(!dirty&&m.t!=='s')continue
   const v=motionValue(m,this.state,this.phase,!!manual)
   if(!v||m.axis.lengthSq()<.1)m.matrix.identity()
   else if(m.t==='t')m.matrix.makeTranslation(m.shift.copy(m.axis).multiplyScalar(v))
   else{
    m.matrix.makeRotationAxis(m.axis,v)
    m.shift.copy(m.pivot).applyMatrix4(m.matrix).negate().add(m.pivot)
    m.matrix.setPosition(m.shift)
   }
  }
  for(const s of this.surfaces){
   if(!s.spins&&!dirty)continue
   const n=s.node
   if(s.internal){
    // The A220 has exposed main wheels. Its doors cover the struts,
    // while the tyres remain visible in the recesses all the way up.
    n.visible=this.state.gear>.00001||!!n.userData.exposed||
     this.meta.airframe==='a221'&&s.motions.some(m=>m.c==='gear'&&Math.abs(m.pivot.x)>2)
    // Restore the stowed transform too. A reversal or a new inspection
    // must not inherit the last visible pose of a hidden strut.
   }
   if(n.userData.updateLinkage){
    n.userData.updateLinkage(s.motions[0].matrix)
    continue
   }
   n.matrix.identity()
   for(const m of s.motions)n.matrix.multiply(m.matrix)
   n.matrix.multiply(s.base);n.matrixWorldNeedsUpdate=true
  }
 }
}
export class AirlinerRig extends SurfaceRig{
 constructor(body,meta,enabled){
  super(body,meta)
  this.enabled=enabled
  this.materials=new Set()
  this.decals=[]
  this.baseFinish={value:0}
  body.traverse(n=>{
   if(!n.isMesh)return
   if(n.material.userData.decal){this.decals.push(n);n.receiveShadow=true;return}
   n.castShadow=n.receiveShadow=true
   const m=n.material
   if(this.materials.has(m))return
   this.materials.add(m)
   if(m.map)m.map.anisotropy=12
   const p=m.userData
   noseRepair(n,meta.selector,this.baseFinish)
   lowerBody(m,meta)
   if(!p.glaze&&!p.cabin){
    // Leave structural grain, seams and metal in place. In plain mode,
    // suppress saturated wingtip decals from secondary texture sheets.
    m.onBeforeCompile=shader=>{
     shader.uniforms.neutralFinish=this.baseFinish
     shader.fragmentShader='uniform float neutralFinish;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      if(neutralFinish>.5){
       float peak=max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b));
       float tint=peak-min(diffuseColor.r,min(diffuseColor.g,diffuseColor.b));
       diffuseColor.rgb=mix(diffuseColor.rgb,${p.fanPart?'vec3(.029,.044,.067)':'vec3(.78,.807,.83)'},smoothstep(.032,.119,tint));
       #ifdef USE_EMISSIVEMAP
         vec3 panes=texture2D(emissiveMap,vEmissiveMapUv).rgb;
         float mask=smoothstep(.04,.4,max(panes.r,max(panes.g,panes.b)));
         diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.021,.034,.054),mask);
       #endif
      }
     `)
    }
    m.customProgramCacheKey=()=>p.fanPart?'3dair-fan':'3dair-neutral-1'
   }
   if(p.glaze){
    m.color.set(0x243849);m.metalness=.49;m.roughness=.15
   }else if(meta.airframe==='crj900'&&m.name==='LandingLtGlass_surface'){
    this.wingLight??={value:0}
    crjReflector(m,meta.grid,this.wingLight)
   }else if(p.cabin){
    m.color.set(0x1b2b36);m.metalness=.23;m.roughness=.22
   }
   if((p.coating||p.paint)&&!p.glaze&&!p.cabin&&!structural.test(m.name)){
    p.painted=true
    m.roughness=clamp(m.roughness,.235,.42)
    m.metalness=clamp(m.metalness,.035,.15)
    p.original=m.map;p.tint=m.color.clone()
   }
   if(p.cabin||p.cabinMask){
    m.emissive.set(0xffdaae);m.emissiveIntensity=0
   }
  })
  this.toggle(true)
  this.animate({gs:380,rate:0},undefined,0,1)
  this.started=false
 }
 toggle(on){
  this.painted=this.enabled&&on
  this.baseFinish.value=this.painted||this.meta.stock?0:1
  for(const m of this.materials){
   const p=m.userData
   if(p.film)continue
   if(p.pigment){
    m.color.copy(this.painted?p.pigment:p.blankColor)
    m.map=this.painted?p.original:p.stock
    m.needsUpdate=true
    continue
   }
   if(!p.painted)continue
   m.map=this.painted?p.original:this.meta.stock?p.stock:null
   if(this.painted||this.meta.stock)m.color.copy(p.tint)
   else m.color.set(0xe4e9ec)
   m.needsUpdate=true
  }
  for(const node of this.decals)node.visible=this.painted
 }
 animate(f,agl,now,day,manual){
  super.animate(f,agl,now,day,manual)
  if(Math.abs(day-(this.day??-2))>.005){
   this.day=day
   for(const m of this.materials)if(m.userData.cabin||m.userData.cabinMask)m.emissiveIntensity=(1-day)*.86
  }
 }
}
