import {NightLights} from './night.js'
import {ShoreWater} from './shore.js'
import {waterShader} from './water-shader.js'
import {groundShader} from './ground-shader.js'
import {cloudTexture} from './volume.js'
import {AirframeShadow} from './shadow.js'
import shader from './sky.glsl?raw'
import {diff,clamp} from './motion.js'
import {sunlight} from './light.js'
import {localReport,closestForecast,conditions} from './weather.js'
const rad=Math.PI/180
let recordings
const fetchData=async (url,signal)=>{
 const r=await fetch(url,{signal})
 if(!r.ok)throw Error('Weather unavailable')
 return r.json()
}
export class Atmosphere{
 constructor(C,scene,nearby){
  this.C=C;this.scene=scene;this.enabled=true;this.lighting='local'
  this.density=new C.Cartesian3()
  this.centers=new C.Cartesian3()
  this.depths=new C.Cartesian3()
  this.extra=[new C.Cartesian4(),new C.Cartesian4()]
  this.light=new C.Cartesian3(-.5,-.35,.8)
  this.anchor=new C.Cartesian2()
  this.north=new C.Cartesian3();this.east=new C.Cartesian3();this.up=new C.Cartesian3()
  this.h=0;this.visibility=48;this.base=0;this.drift={x:0,y:0}
  this.shadow=new AirframeShadow(C,scene)
  this.night=new NightLights(C,scene)
  this.water=new ShoreWater(C,scene)
  this.cloudSlots=[new C.Cartesian4(),new C.Cartesian4(),new C.Cartesian4(),...this.extra]
  this.decks=[]
  this.volume=cloudTexture(C,scene,shader.replace('// SHARED_WATER',waterShader).replace('// SHARED_GROUND',groundShader))
  this.stage=scene.postProcessStages.add(new C.PostProcessStage({
   fragmentShader:this.volume.shader,
   uniforms:{...nearby,...this.night.uniforms,...this.water.uniforms,...this.shadow.uniforms,...this.volume.uniforms,heightKm:()=>this.h,upEye:()=>this.up,northEye:()=>this.north,eastEye:()=>this.east,
   anchor:()=>this.anchor,visibilityKm:()=>this.enabled?this.visibility:48,lightDir:()=>this.light,
   overcast:()=>this.overcast??0,cloudCount:()=>this.decks.length,
   ...Object.fromEntries(this.cloudSlots.map((_,i)=>['deck'+i,()=>this.decks[i]??C.Cartesian4.ZERO]))}
  }))
 }
 setConditions(f,snap=false){
  const time=this.recorded?f.at:Date.now()
  this.report=localReport(this.observations,f,time)
  const data=this.regional?closestForecast(this.regional,f):this.live
  this.weather=data?.current
  this.target=conditions(data,this.report)
  this.wind=this.target.wind;this.speed=this.target.speed
  if(snap)this.blend(1)
 }
 blend(factor){
  const t=this.target
  if(!t)return
  const mix=(a,b)=>a+(b-a)*factor
  for(const [i,k] of ['x','y','z'].entries()){
   this.density[k]=mix(this.density[k],t.density[i])
   this.centers[k]=mix(this.centers[k],t.centers[i])
   this.depths[k]=mix(this.depths[k],t.depths[i])
  }
  for(const [i,v] of this.extra.entries()){
   const snap=v.z<.01
   if(t.density[i+3]>.005){
    v.x=snap?t.centers[i+3]:mix(v.x,t.centers[i+3])
    v.y=snap?t.depths[i+3]:mix(v.y,t.depths[i+3])
   }
   v.z=mix(v.z,t.density[i+3]);v.w=t.type[i]
  }
  for(const k of ['visibility','base'])this[k]=mix(this[k],t[k])
 }
 async load(f,reset=true,recorded=false){
  if(reset){
   this.recorded=recorded;this.regional=null;this.live=null;this.observations=[]
   this.weather=null;this.report=null;this.visibility=48;this.base=0;this.target=null
   this.density.x=this.density.y=this.density.z=0;this.extra.forEach(v=>v.z=0)
   this.home=[f.lat,f.lon];this.drift={x:0,y:0}
   this.speed=0;this.wind=0;this.previous=null;this.lastPosition=0;this.lastCheck=0
   this.setConditions(f,true)
  }
  const seq=this.seq=(this.seq??0)+1
  this.updated=Date.now();this.weatherAt=[f.lat,f.lon]
  this.controller?.abort()
  this.controller=new AbortController()
  const signal=AbortSignal.any([this.controller.signal,AbortSignal.timeout(8500)])
  if(recorded){
   // A replay never borrows current weather. Read only the matching snapshot.
   recordings??=fetchData('/data/conditions.json',AbortSignal.timeout(8500)).catch(()=>{recordings=null})
   const data=(await recordings)?.[f.call]
   if(!data||seq!==this.seq)return
   this.regional=data.regional;this.observations=data.observations
   this.home=[data.regional[0].lat,data.regional[0].lon]
   this.setConditions(f,true)
   return
  }
  const key=[Math.round(f.lat*4)/4,Math.round(f.lon*4)/4]
  const current='cloud_cover_low,cloud_cover_mid,cloud_cover_high,wind_speed_10m,wind_direction_10m,visibility'
  const url=new URL('https://api.open-meteo.com/v1/forecast')
  url.search=new URLSearchParams({latitude:key[0],longitude:key[1],current,timezone:'GMT'})
  const [data,stations]=await Promise.all([fetchData(url,signal).catch(()=>null),
   fetchData('/api/stations?'+new URLSearchParams({lat:f.lat.toFixed(2),lon:f.lon.toFixed(2)}),signal).catch(()=>null)])
  if(seq!==this.seq)return
  this.live=data;this.observations=stations?.observations||[]
  this.setConditions(f,reset)
 }
 // These values are identical for every screen pixel. Sort the five
 // station and forecast layers here, retaining their original profile.
 prepareClouds(){
  const decks=this.decks
  decks.length=0
  this.overcast=0
  if(!this.enabled)return
  this.overcast=Math.max(this.density.x,this.density.y,this.extra[0].z,this.extra[1].z)
  for(const [i,k] of ['x','y','z'].entries()){
   const v=this.cloudSlots[i]
   v.x=this.centers[k];v.y=this.depths[k];v.z=this.density[k];v.w=i
  }
  for(const v of this.cloudSlots)if(v.z>=.018&&v.y>=.001)decks.push(v)
  decks.sort((a,b)=>a.x-b.x)
 }
 update(frame,f,alt,offset,time){
  const C=this.C,cam=this.scene.camera
  const transform=C.Matrix4.multiply(cam.viewMatrix,frame,new C.Matrix4())
  const basis=(v,out)=>C.Matrix4.multiplyByPointAsVector(transform,v,out)
  basis(C.Cartesian3.UNIT_X,this.east);basis(C.Cartesian3.UNIT_Y,this.north);basis(C.Cartesian3.UNIT_Z,this.up)
  this.h=(alt+offset.y)*.001
  const now=Date.now(),since=now-this.updated
  const moveX=diff(this.weatherAt[1],f.lon)*Math.cos(f.lat*rad),moveY=f.lat-this.weatherAt[0]
  if(!this.recorded&&(since>600000||since>35000&&Math.hypot(moveX,moveY)>.36))this.load(f,false)
  const skip=this.recorded&&Math.abs(f.at-this.lastPosition)>1500
  if(skip||now-this.lastCheck>2000){
   this.lastCheck=now
   if(this.target)this.setConditions(f,skip)
  }
  const dt=this.recorded?clamp((f.at-this.lastPosition)*.001,0,.4):clamp((now-(this.previous??now))*.001,0,1)
  this.lastPosition=f.at;this.previous=now
  this.blend(1-Math.exp(-dt*.095))
  this.prepareClouds()
  this.drift.x+=Math.sin(this.wind)*this.speed*dt
  this.drift.y+=Math.cos(this.wind)*this.speed*dt
  this.anchor.x=diff(this.home[1],f.lon)*111.2*Math.cos(this.home[0]*rad)+offset.x*.001+this.drift.x
  this.anchor.y=(f.lat-this.home[0])*111.2-offset.z*.001+this.drift.y
  if(Math.abs(this.home[0]-f.lat)>2||Math.abs(diff(this.home[1],f.lon))>4){
   this.drift.x=this.anchor.x-offset.x*.001;this.drift.y=this.anchor.y+offset.z*.001;this.home=[f.lat,f.lon]
  }
  const sun=sunlight(f,alt,time,this.lighting)
  this.night.update(f,sun)
  this.water.update(f,sun,this.wind,this.speed,dt)
  this.light.x=sun.x;this.light.y=sun.y;this.light.z=sun.z
  const shadow=(center,radius,cover)=>cover*clamp((center+radius-alt*.001)/Math.max(.05,radius*1.35),0,1)
  let shade=0
  if(this.enabled){
   for(const k of ['x','y','z'])shade=Math.max(shade,shadow(this.centers[k],this.depths[k],this.density[k])*(k==='z'?.25:1))
   for(const layer of this.extra)shade=Math.max(shade,shadow(layer.x,layer.y,layer.z)*(layer.w===2?.25:1))
  }
  const height=alt*.001
  let above=0,below=0
  if(this.enabled){
   const reflection=(center,radius,coverage)=>{
    if(radius<=0||coverage<.01)return
    const depth=(center-height)/Math.max(.15,radius)
    above=Math.max(above,coverage*clamp(1+depth,0,1))
    below=Math.max(below,coverage*clamp(1-depth,0,1))
   }
   for(const k of ['x','y','z'])reflection(this.centers[k],this.depths[k],this.density[k])
   for(const layer of this.extra)reflection(layer.x,layer.y,layer.z)
  }
  return {...sun,shade,above,below,height}
 }
}
