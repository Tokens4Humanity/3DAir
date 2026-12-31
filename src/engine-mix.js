import {Quaternion,Vector3} from 'three'
import {clamp,ease} from './motion.js'

// Unrigged archival models have no engine metadata. Inlet / propeller
// locations in metres relative to the viewer origin, mirrored about X=0.
// Based on fan bounds or estimated at the nacelle on single-piece shells.
const archive={
 a318:[6.29,-2.8,-5.5],a319:[6.29,-2.77,-5.96],a320:[5.736,-2.57,-6.62],a321:[6.29,-2.68,-4.21],
 a19n:[5.77,-2.61,-6.22],a20n:[5.77,-2.61,-6.51],a21n:[5.77,-2.61,-5.7],
 a332:[9.4,-3.97,-8.74],a333:[9.4,-3.9,-8.9],a343:[9.12,-3.87,-6.84,19.31,-2.65,-.22],
 a346:[9.51,-4.02,-8.95,20.56,-3.18,-2.36],a359:[10.37,-3.8,-10.3],a380:[14.86,-5.99,-12.1,25.42,-5,-3.84],
 an225:[9.46,-.64,-17.38,15.92,-.42,-12.85,22.43,-.2,-8.38],atr42:[3.96,.45,-5.11],
 b736:[5,-3.2,-5.3],b737:[5,-3.2,-5.4],b738:[5.19,-3.24,-5.07],b739:[5,-3.2,-5.5],
 b37m:[5.11,-3,-5.85],b38m:[5.11,-3,-5.65],b39m:[5.11,-3,-5.54],b3xm:[5.11,-3,-5.35],
 b744:[13.38,-5.03,-8.87,21.26,-4.37,-1.28],b748:[11.9,-5,-10.5,21,-3.8,-1.9],
 b752:[6.43,-3,-6.75],b753:[6.5,-3,-5.3],b762:[7.95,-3.76,-6.4],b763:[7.95,-3.76,-6.3],b764:[7.95,-3.76,-5.7],
 b772:[9.89,-4.12,-10.16],b773:[9.89,-4.12,-9.88],b788:[9.71,-3.28,-9.31],b789:[9.71,-3.35,-9.3],
 bae146:[3.6,.1,-4.65,7.19,.25,-2.97],beluga:[8.14,-4.27,-9.16],citation:[1.29,-.2,.9],
 crj700:[2.31,.25,6.28],crj900:[2.32,.19,8.35],cs100:[5.54,-2.68,-7.08],cs300:[5.54,-2.62,-6.52],
 e170:[4.04,-2.5,-4.72],e190:[4.04,-2.76,-5.92],e175:[4.11,-2.5,-5.36],e195:[4.11,-2.76,-6.05],
 heli:[0,1.79,-.32],pa28:[0,.22,-3.38],q400:[4.36,.07,-5.32],c172:[0,.47,-3.79]
}
const piston=new Set('C150 C152 C172 C180 C182 C195 C210 C310 C421 BE18 BE35 SR22 DA40 DA42 AA1 M20T PA23 PA24 PA28 P28A P32R PA18 ECHO SIRA P06T TWEN P28R P28B SR20 S22T M20P C82S C82T C82R P210'.split(' '))
const turbo=new Set('AT45 AT46 AT72 AT75 AT76 B190 BE20 C208 TBM9 DH8A DH8B DH8C DH8D DHC6 EPIC PC12'.split(' '))
const helicopter=new Set(['EC35','B06','R22','R44','S76'])
export function propulsion(type){
 if(type==='ASK2')return 'glider'
 if(helicopter.has(type))return 'rotor'
 if(turbo.has(type))return 'turboprop'
 if(piston.has(type))return 'prop'
 return 'jet'
}
export function archivedSites(key){
 const data=archive[key]||[],points=[]
 for(let i=0;i<data.length;i+=3){
  const [x,y,z]=data.slice(i,i+3)
  if(x)points.push(new Vector3(-x,y,z))
  points.push(new Vector3(x,y,z))
 }
 return points
}

export function powerplant(air,id){
 const key=id.key,type=id.renderType||id.type
 const kind=propulsion(type)
 const span=air.span
 const body=air.body
 let sites=[]
 const local=([x,y,z])=>new Vector3(x,y,z).multiply(body.scale).add(body.position)
 // Use the physical inlets on the detailed fleet. Shaft pivots alone can
 // be several metres behind the visible fan in these source files.
 if(air.inlets?.length)sites=air.inlets.map(local)
 else if(air.rig&&key!=='a320'){
  for(const m of air.rig.motions){
   if(m.t!=='s'||!m.p||kind==='rotor'&&Math.abs(m.axis.y)<.8)continue
   const p=local(m.p)
   if(sites.some(v=>Math.abs(p.x-v.x)<.38))continue
   sites.push(p)
  }
 }
 if(!sites.length)sites=archivedSites(key)
 if(!sites.length&&kind!=='glider')sites=[new Vector3()]
 const layers=kind==='jet'?['intake','exhaust']:kind==='turboprop'?['prop','intake']:kind==='glider'?[]:[kind]
 // A glider has just the sound of the air over the wings.
 const rate=kind==='jet'?clamp((37.57/span)**.18,.83,1.18):kind==='turboprop'?.89:kind==='rotor'?(type==='S76'?1.13:.93):.98
 return {kind,span,sites,rate,layers}
}

// The camera, its right vector and the selected point are in aircraft
// coordinates. Treat the two sides as independent emitters. Moving the
// camera doesn't change shaft RPM. Only starting and stopping does.
const db=x=>10**(x/20)
const sat=x=>clamp(x,0,1)
export function mixSnapshot(model,ear,right,aim,radius=1,power=1,rpm=1,studio=false){
 const {span,kind,rate,sites,layers}=model
 const dolly=clamp(-Math.log2(radius),-3,1.35)
 const optics=clamp(Math.log2(power),0,6.6)
 const close=sat(.49*dolly+.16*optics),far=sat(-dolly/2.8)
 const boost=clamp(dolly*(dolly<0?5.8:3.4)+optics*.71,-17,7.6)
 const travel=db(boost),aimWeight=ease(sat(.66*dolly+.38*optics))
 const speed=sat(rpm)
 const voices=[]
 for(const site of sites){
  const x=ear.x-site.x,y=ear.y-site.y,z=ear.z-site.z,r=Math.max(.001,Math.hypot(x,y,z))
  const forward=-z/r,above=y/r,side=x/r
  const projected=-(x*right.x+y*right.y+z*right.z)/r
  const pan=.86*Math.tanh((2.4+.68*optics)*projected)
  const facing=clamp((1+forward)*.5,0,1)
  const lateral=Math.sign(site.x)*side
  const selection=aim.distanceTo(site)/span
  const focused=Math.exp(-selection*selection/.021)*aimWeight
  const shade=sat(above*.86+.35*Math.max(0,-lateral))
  const level=travel*speed**1.35/Math.sqrt(sites.length)*db(
   1.65*lateral-2.1*above+.9*Math.max(0,-forward)+3.6*focused-1.6*aimWeight)
  const openness=(1-.50*shade)*(1-.75*far)*(.79+.31*close+.23*focused)
  for(const layer of layers){
   let weight,hz,pitch=rate
   if(layer==='intake'){
    weight=(.17+.9*facing)*(kind==='turboprop'?.56:1)
    hz=1330+8200*facing
   }else if(layer==='exhaust'){
    weight=.19+.9*(1-facing)
    hz=2350+2550*(1-facing)
   }else if(layer==='prop'){
    weight=.85+.16*facing
    hz=1480+2420*facing
   }else{
    weight=.94-.14*above
    hz=1780+2600*Math.abs(side)
   }
   pitch*=.5+.5*speed
   voices.push({layer,gain:level*weight,cutoff:clamp(hz*openness,430,15500),pan,pitch})
  }
 }
 if(!studio){
  const high=ear.y/Math.max(.001,ear.length())
  const cross=Math.abs(ear.x)/Math.max(.001,ear.length())
  const air=(kind==='glider'?.9:.152+.11*cross+.042*high)*db(boost*.69)
  for(const sign of [-1,1])voices.push({layer:'air',gain:air*Math.SQRT1_2,cutoff:clamp(5300+2650*cross-3900*far+1300*close,1100,11000),pan:sign*.75,pitch:1})
 }
 return voices
}

export class ListeningPoint{
 inverse=new Quaternion()
 ear=new Vector3()
 right=new Vector3()
 center=new Vector3()
 measure(air){
  this.inverse.copy(air.pivot.quaternion).invert()
  this.ear.copy(air.camera.position).applyQuaternion(this.inverse)
  this.right.set(1,0,0).applyQuaternion(air.camera.quaternion).applyQuaternion(this.inverse)
  return this
 }
}
