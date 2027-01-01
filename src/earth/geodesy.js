import {Matrix4,Vector3} from 'three'
import {rad,radius} from './map-grid.js'
export {rad,radius,project,unproject,tileId,ancestor} from './map-grid.js'

// Leave room above Earth's highest ranges for geoid and survey errors.
export const terrainCeiling=9100
const flattening=1/298.257223563
const eccentricity2=flattening*(2-flattening)

// Latitude and longitude in degrees. Height and all Cartesian lengths in metres.
export function ecef(lat,lon,height=0,out=new Vector3()){
 const a=lat*rad,b=lon*rad,s=Math.sin(a)
 const n=radius/Math.sqrt(1-eccentricity2*s*s)
 const r=(n+height)*Math.cos(a)
 return out.set(r*Math.cos(b),r*Math.sin(b),(n*(1-eccentricity2)+height)*s)
}

// Earth coordinates stay in JS doubles. The renderer uploads a relative
// model-view matrix per tile, never a single-precision Earth translation.
export function localFrame({lat,lon},height){
 const a=lat*rad,b=lon*rad
 const center=ecef(lat,lon,height)
 const east=new Vector3(-Math.sin(b),Math.cos(b),0)
 const up=new Vector3(Math.cos(a)*Math.cos(b),Math.cos(a)*Math.sin(b),Math.sin(a))
 const north=new Vector3().crossVectors(up,east)
 const toEarth=new Matrix4().makeBasis(east,up,north.clone().negate()).setPosition(center)
 return {center,east,up,north,toEarth,toLocal:toEarth.clone().invert()}
}

export function viewInSpace(camera,frame){
 camera.updateMatrixWorld()
 const world=new Matrix4().multiplyMatrices(frame.toEarth,camera.matrixWorld)
 const clip=new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(frame.toLocal)
 const axis=i=>new Vector3().setFromMatrixColumn(world,i)
 return {camera,clip,eye:new Vector3().setFromMatrixPosition(world),right:axis(0),
  up:axis(1),direction:axis(2).negate(),fovy:camera.fov*rad,aspect:camera.aspect}
}
