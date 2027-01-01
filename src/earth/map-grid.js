// Pure map and raster math shared with the satellite view on phones.
export const rad=Math.PI/180
export const radius=6378137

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

// Decode elevation in metres before any filtering or resampling.
export const terrarium=(r,g,b)=>r*256+g+b/256-32768
