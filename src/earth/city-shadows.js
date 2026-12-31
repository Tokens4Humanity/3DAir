import {Vector3} from 'three'
import {CityDepth} from './city-depth.js'

export class CityShadows extends CityDepth{
 constructor(){
  super()
  this.settings=new Vector3()
 }
 update(renderer,scene,plan){
  const {sun,agl,height}=plan
  if(sun.z<=.09||agl>4200||!scene.children.length){
   this.clear()
   return
  }
  const size=height<660?1024:2048
  const radius=Math.max(1150,Math.min(5400,3.1*agl+680)),range=radius*2+1800
  const axis=new Vector3(sun.x,sun.z,-sun.y).normalize()
  if(this.capture(renderer,scene,plan,{size,radius,range,axis})){
   this.settings.set(1/size,(radius*2/size+.54)/(2*range-1),Math.min(.36,(sun.z-.09)*2))
  }
 }
 clear(){
  super.clear()
  this.settings.set(0,0,0)
 }
}
