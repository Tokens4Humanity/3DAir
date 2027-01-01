import {NightLights} from './night.js'
import {ShoreWater} from './shore.js'
import {waterShader} from './water-shader.js'
import {groundShader} from './ground-shader.js'
import {cloudTexture} from './volume.js'
import {AirframeShadow} from './shadow.js'
import shader from './sky.glsl?raw'
import {FlightWeather} from './flight-weather.js'

export class Atmosphere extends FlightWeather{
 constructor(C,scene,nearby){
  super()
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
 update(frame,f,alt,offset,time){
  const C=this.C,cam=this.scene.camera
  const transform=C.Matrix4.multiply(cam.viewMatrix,frame,new C.Matrix4())
  const basis=(v,out)=>C.Matrix4.multiplyByPointAsVector(transform,v,out)
  basis(C.Cartesian3.UNIT_X,this.east);basis(C.Cartesian3.UNIT_Y,this.north);basis(C.Cartesian3.UNIT_Z,this.up)
  return super.update(f,alt,offset,time)
 }
}
