import {clamp,ease} from './motion.js'
const rad=Math.PI/180
// NOAA Global Monitoring Laboratory, General Solar Position Calculations.
// Unit vector in the same east/north/up frame as Cesium. UTC throughout.
export function solarVector(lat,lon,time){
 const year=new Date(time).getUTCFullYear(),jan=Date.UTC(year,0,1)
 const count=(Date.UTC(year+1,0,1)-jan)/86400000
 const g=2*Math.PI/count*((time-jan)/86400000-.5)
 const sin=Math.sin,cos=Math.cos
 const eq=229.18*(.000075+.001868*cos(g)-.032077*sin(g)-.014615*cos(2*g)-.040849*sin(2*g))
 const decl=.006918-.399912*cos(g)+.070257*sin(g)-.006758*cos(2*g)+.000907*sin(2*g)-.002697*cos(3*g)+.00148*sin(3*g)
 const ha=(((time-jan)%86400000/60000+eq)/4+lon-180)*rad
 const phi=lat*rad
 return {x:-cos(decl)*sin(ha),y:cos(phi)*sin(decl)-sin(phi)*cos(decl)*cos(ha),z:sin(phi)*sin(decl)+cos(phi)*cos(decl)*cos(ha)}
}
export function sunlight(f,alt,time,mode='local'){
 let v=solarVector(f.lat,f.lon,time)
 if(mode!=='local'){
  const bearing=(f.heading+(mode==='golden'?-114:-42))*rad
  const elevation=(mode==='night'?-22:mode==='golden'?6.5:39)*rad
  v={x:Math.sin(bearing)*Math.cos(elevation),y:Math.cos(bearing)*Math.cos(elevation),z:Math.sin(elevation)}
 }
 const z=v.z+Math.sqrt(2*Math.max(0,alt)/6371008.8)
 return {...v,day:ease(clamp((z+.14)/.23,0,1)),strength:ease(clamp((z+.012)/.085,0,1)),warm:1-ease(clamp((z+.005)/.43,0,1))}
}
