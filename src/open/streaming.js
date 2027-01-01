import {Vector3} from 'three'
import {detailTargets} from '../streaming.js'
export {terrainSamples} from '../streaming.js'

export function updateDetail(tiles,...args){
 const {coverage,error,density,falloff}=detailTargets(tiles.error,...args)
 Object.assign(tiles,{coverage,error,density,falloff})
}

// A point at altitude zero is a poor proxy for a visible street in a city
// above sea level, or for the ground ahead of a low, oblique camera. Use
// six angular samples of visible tile bounds during the handoff.
// These are approximate coverage checks, not height or collision samples.
const samples=[[.5,.51],[.23,.32],[.77,.32],[.22,.81],[.5,.88],[.78,.81]]
export class GroundView{
 constructor(){
  this.rays=[]
  this.offset=new Vector3()
 }
 begin({eye,direction,right,up,fovy,aspect}){
  this.eye=eye
  this.best=Infinity
  this.visible=0
  this.rays.length=0
  this.fovScale=2*Math.tan(fovy*.5)
  for(const [x,y] of samples){
   const dir=direction.clone().addScaledVector(right,(x-.5)*this.fovScale*aspect)
    .addScaledVector(up,(.5-y)*this.fovScale).normalize()
   if(eye.dot(dir)<0)this.rays.push({dir,error:Infinity})
  }
 }
 observe(tile){
  const sphere=tile.boundingSphere,error=tile.geometricError
  if(!this.eye||!sphere||!Number.isFinite(error))return
  this.visible++
  const delta=this.offset.subVectors(sphere.center,this.eye)
  const distance2=delta.lengthSq()
  for(const ray of this.rays){
   const d=delta.dot(ray.dir)
   if(d<=0||distance2-d*d>sphere.radius*sphere.radius)continue
   this.best=Math.min(this.best,error)
   ray.error=Math.min(ray.error,error/(this.fovScale*d))
  }
 }
 ready(loaded,elapsed){
  if(!this.rays.length)return true
  if(loaded&&this.visible>0)return true
  const limit=elapsed>1800?.055:.035
  const good=this.rays.filter(r=>r.error<=limit).length
  return good>=Math.ceil(this.rays.length*.75)
 }
}
