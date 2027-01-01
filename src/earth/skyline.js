import {MathUtils,Vector3} from 'three'
import {CityDepth} from './city-depth.js'

const vertical={axis:new Vector3(0,1,0),radius:1980,range:1250,size:1024}

// Top surfaces of the buildings already selected for display. This
// independent depth map follows the local vertical as the sun moves.
export class Skyline extends CityDepth{
 update(renderer,scene,plan){
  if(!plan.reflective||plan.high===false||plan.sun.z<=.09||plan.agl>=920||plan.height<600||!scene.children.length){
   this.strength=0
   this.clear()
   return
  }
  this.strength=(1-MathUtils.smoothstep(plan.agl,660,920))*MathUtils.smoothstep(plan.sun.z,.09,.28)
  this.capture(renderer,scene,plan,vertical)
 }
}
