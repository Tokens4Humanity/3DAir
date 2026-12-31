import * as T from 'three'
import {clamp} from './motion.js'
import {beamPower} from './exterior-lights.js'

// Lamp coordinates from the model are in its uncentred body frame. For
// legacy exteriors without lamps, locate the actual wing and tail surfaces.
function stations(air,points,kind){
 const lamps=(air.rig?.lights||[]).map(l=>({...l,at:new T.Vector3(...l.p).applyMatrix4(air.body.matrixWorld)}))
 const red=[1,.012,.004],green=[.015,1,.21],white=[.99,.98,.93]
 const has=k=>lamps.some(l=>l.k===k)
 function vertex(score){
  let best=-Infinity,at=new T.Vector3()
  for(let i=0;i<points.length;i+=3){
   const x=points[i],y=points[i+1],z=points[i+2],s=score(x,y,z)
   if(s>best){best=s;at.set(x,y,z)}
  }
  return at.multiplyScalar(air.span)
 }
 if(!has('nav')){
  // Avoid using rotating helicopter blades as stationary light mounts.
  if(kind!=='rotor'){
   for(const sign of [-1,1]){
    const at=vertex((x,y,z)=>sign*x-.047*z-.06*y)
    at.x+=sign*.001*air.span
    lamps.push({k:'nav',at,col:sign<0?red:green})
   }
  }else{
   for(const sign of [-1,1]){
    const at=vertex((x,y,z)=>y<.036&&z<.05?sign*x-.025*z:-Infinity)
    lamps.push({k:'nav',at,col:sign<0?red:green})
   }
  }
  lamps.push({k:'nav',at:vertex((x,y,z)=>z-.12*Math.abs(x)),col:white})
 }
 if(!has('beacon')&&kind!=='glider'){
  const at=vertex((x,y,z)=>Math.abs(z)<.16&&Math.abs(x)<.045?y-.5*Math.abs(x)-.025*Math.abs(z):-Infinity)
  if(kind==='rotor')at.copy(vertex((x,y,z)=>y+.55*z))
  lamps.push({k:'beacon',at,col:red})
 }
 if(!has('strobe')&&kind!=='glider'){
  for(const l of lamps.filter(l=>l.k==='nav'&&Math.abs(l.at.x)>air.span*.06))lamps.push({k:'strobe',at:l.at.clone(),col:white})
 }
 return lamps
}

function lensTexture(){
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=256
 const ctx=canvas.getContext('2d')
 const g=ctx.createRadialGradient(128,128,0,128,128,128)
 for(const [x,a] of [[0,1],[.036,1],[.062,.83],[.088,.47],[.16,.22],[.35,.076],[.62,.023],[1,0]])g.addColorStop(x,'rgba(255,255,255,'+a+')')
 ctx.fillStyle=g;ctx.fillRect(0,0,256,256)
 return new T.CanvasTexture(canvas)
}

// A small illuminated core, a halo occluded by the airframe, and local
// light reflected off the wing, fuselage or door next to each fixture.
export class StudioLighting{
 constructor(air){
  this.air=air
  this.rim=new T.DirectionalLight(0x9ec8ff,0)
  this.rim.position.set(44,23,56)
  this.bounce=new T.DirectionalLight(0xb7d2ff,0)
  this.bounce.position.set(-49,-63,24)
  this.lamps=new T.Group()
  this.lamps.visible=false
  this.tex=lensTexture()
  air.scene.add(this.rim,this.bounce,this.lamps)
 }
 clear(){
  this.lamps.traverse(o=>{o.material?.dispose()})
  this.lamps.clear()
  this.emitters=[]
 }
 setup(points,kind){
  this.clear()
  const span=this.air.span
  for(const {k,at,col,diameter,gearOnly,d} of stations(this.air,points,kind)){
   const nav=k==='nav',beacon=k==='beacon',landing=k==='landing',strobe=k==='strobe'
   const color=new T.Color(...col)
   if(nav&&col[0]>.9&&col[1]<.5)color.setRGB(1,.006,.003)
   if(nav&&col[1]>.8&&col[0]<.5)color.setRGB(.009,1,.24)
   if(beacon)color.setRGB(1,.008,.003)
   const size=diameter?diameter*14:span*(nav?.064:beacon?.08:landing?.122:.105)
   const flare=(c,scale)=>{
    const sprite=new T.Sprite(new T.SpriteMaterial({map:this.tex,color:c,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}))
    sprite.position.copy(at);sprite.scale.setScalar(size*scale)
    sprite.renderOrder=5
    this.lamps.add(sprite)
    return sprite
   }
   const halo=flare(color,1),core=flare(color.clone().lerp(new T.Color(1,1,1),.68),.17)
   let spill
   if(beacon||nav||landing){
    spill=new T.PointLight(color,0,span*(nav?.052:.09),2)
    spill.position.copy(at)
    const nudge=span*.004
    if(nav){spill.position.x+=Math.sign(at.x)*nudge;spill.position.z-=nudge}
    if(beacon)spill.position.y+=Math.sign(at.y)*nudge
    if(landing){spill.position.y-=nudge;spill.position.z-=nudge}
    this.lamps.add(spill)
   }
   const beam=diameter?new T.Vector3(...d).normalize():null
   this.emitters.push({nav,beacon,landing,strobe,halo,core,spill,beam,gearOnly,size})
  }
 }
 mode(dark){
  const {sun,hemisphere,scene,renderer}=this.air
  this.dark=dark
  this.lamps.visible=dark
  this.rim.intensity=dark?1.2:0
  this.bounce.intensity=dark?.31:.12
  sun.color.set(dark?0xb5ccff:0xfff9f1)
  sun.position.set(-38,84,-25)
  sun.intensity=dark?.47:1.94
  hemisphere.intensity=dark?.45:.64
  hemisphere.color.set(dark?0x809ed8:0xd2ebff)
  hemisphere.groundColor.set(dark?0x49577b:0xe4e9f4)
  scene.environmentIntensity=dark?.133:.42
  renderer.toneMappingExposure=dark?.97:.95
 }
 update(now,offset,gear,zoom){
  if(!this.dark)return
  const p=now%1300
  const pulse=(center,width)=>Math.exp(-((p-center)**2)/(width*width))
  const flash=pulse(98,24)+pulse(220,22),beacon=pulse(790,69)
  const front=clamp(.24-.85*offset.z/offset.length(),0,1)
  const span=this.air.span
  for(const l of this.emitters){
   const facing=l.beam?beamPower(l.beam.dot(offset)/offset.length()):front
   const energy=l.strobe?flash:l.beacon?beacon:l.gearOnly?+(gear>=.999)*facing:l.landing?facing*T.MathUtils.smoothstep(gear,.79,.99):1
   const spread=zoom>1?Math.max(.38,zoom**-.36):1
   const scale=l.size*spread
   l.halo.visible=l.core.visible=energy>.01
   l.halo.scale.setScalar(scale)
   l.core.scale.setScalar(scale*.17)
   l.halo.material.opacity=energy
   l.core.material.opacity=energy*(l.nav?.58:.93)
   if(l.spill)l.spill.intensity=energy*span*span*(l.nav?.000032:l.beam?.000033:l.landing?.00019:.000106)
  }
  // With stationary surfaces the scene only needs frames around the pulses.
  if(p<278||p>1260||p>600&&p<980)return 0
  return p<=600?601-p:1261-p
 }
}
