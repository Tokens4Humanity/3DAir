import {Vector2,Vector3,Vector4} from 'three'
import {NightLights} from './night.js'
import {ShoreWater} from './shore.js'
import {waterShader} from '../water-shader.js'
import {groundShader} from '../ground-shader.js'
import {cloudTexture} from './volume.js'
import {AirframeShadow} from './shadow.js'
import shader from './sky.glsl?raw'
import {FlightWeather} from '../flight-weather.js'

export class Atmosphere extends FlightWeather{
 constructor(nearby){
  super()
  this.enabled=true;this.lighting='local'
  this.density=new Vector3()
  this.centers=new Vector3()
  this.depths=new Vector3()
  this.extra=[new Vector4(),new Vector4()]
  this.light=new Vector3(-.5,-.35,.8)
  this.anchor=new Vector2()
  this.h=0;this.visibility=48;this.base=0;this.drift={x:0,y:0}
  this.shadow=new AirframeShadow()
  this.night=new NightLights()
  this.water=new ShoreWater()
  this.cloudSlots=[new Vector4(),new Vector4(),new Vector4(),...this.extra]
  this.decks=[]
  this.volume=cloudTexture(shader.replace('// SHARED_WATER',waterShader).replace('// SHARED_GROUND',groundShader))
  this.shader=this.volume.shader
  const empty=new Vector4(0,0,0,0)
  this.uniforms={...nearby,...this.night.uniforms,...this.water.uniforms,...this.shadow.uniforms,
   ...this.volume.uniforms,flightHeight:()=>this.h,anchor:()=>this.anchor,
   visibilityKm:()=>this.enabled?this.visibility:48,lightDir:()=>this.light,
   overcast:()=>this.overcast??0,cloudCount:()=>this.decks.length,
   ...Object.fromEntries(this.cloudSlots.map((_,i)=>['deck'+i,()=>this.decks[i]??empty]))}
 }
}
