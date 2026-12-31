import {Matrix4,Vector3} from 'three'

export const rad=Math.PI/180
export const radius=6378137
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

// Fractional XYZ coordinates. Wrap longitude but never wrap the poles.
export function project(lat,lon,z){
 const scale=2**z
 const y=.5-Math.asinh(Math.tan(Math.max(-90,Math.min(90,lat))*rad))/(2*Math.PI)
 const x=lon/360+.5
 return {x:(x-Math.floor(x))*scale,y:Math.max(0,Math.min(1-Number.EPSILON,y))*scale,z}
}
export function unproject({x,y,z}){
 const scale=2**-z
 return {lat:Math.atan(Math.sinh((1-2*y*scale)*Math.PI))/rad,lon:(x*scale-.5)*360}
}
export const tileId=({x,y,z})=>z+'/'+x+'/'+y
export function ancestor({x,y,z},level=z-1){
 const scale=2**(level-z)
 return {x:Math.floor(x*scale),y:Math.floor(y*scale),z:level}
}
