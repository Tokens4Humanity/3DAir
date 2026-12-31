import {meanSeaLevel} from 'egm96-universal'
import strips from './runways.json' with {type:'json'}

// The server uses geographic coordinates and has no dependency on the browser player.
const clamp=(value,low,high)=>Math.max(low,Math.min(value,high))
const diff=(a,b)=>{const degrees=b-a;return degrees-360*Math.floor((degrees+180)/360)}

const cells=new Map(),rad=Math.PI/180
const cell=(lat,lon)=>Math.floor(lat*2)*720+(Math.floor(lon*2)+720)%720
for(const [airport,width,lat,lon,low,le,y,x,high,he] of strips){
 const dx=diff(lon,x)*111195*Math.cos(lat*rad),dy=(y-lat)*111195
 const length=Math.hypot(dx,dy)
 if(length<100||length>9000)continue
 const key=cell(lat,lon)
 if(!cells.has(key))cells.set(key,[])
 cells.get(key).push({airport,width:width*.3048,lat,lon,low,high,le,he,length,
  bearing:Math.atan2(dx,dy)/rad,ux:dx/length,uy:dy/length})
}

// Match an aligned strip to limit prediction and estimate local height. Never
// snap an aircraft onto a centreline or claim that a landing has occurred.
export function matchRunway(f){
 if(!Number.isFinite(f.track)||f.gs>265||f.gs<5)return
 const msl=f.geo!=null?f.geo-(f.undulation??0)/.3048:f.baro
 if(!Number.isFinite(msl)||msl>18000)return
 const scale=111195*Math.cos(f.lat*rad)
 let best=Infinity,runway
 const reach=Math.min(8,Math.ceil(22000/Math.max(1,scale)))
 for(let i=-1;i<=1;i++)for(let j=-reach;j<=reach;j++){
  const nearby=cells.get(cell(f.lat+i/2,f.lon+j/2))
  if(!nearby)continue
  for(const s of nearby){
   const x=diff(s.lon,f.lon)*scale,y=(f.lat-s.lat)*111195
   if(Math.abs(x)>13500||Math.abs(y)>13500)continue
   const along=x*s.ux+y*s.uy
   const angle=Math.abs(diff(s.bearing,f.track)),reverse=angle>90
   const error=reverse?180-angle:angle
   if(error>12)continue
   const travel=reverse?s.length-along:along
   if(travel< -4400||travel>s.length+65)continue
   const side=Math.abs(x*s.uy-y*s.ux)
   if(side>Math.max(34,s.width/2+23)+Math.max(0,-travel)*.045)continue
   const elevation=s.low+(s.high-s.low)*clamp(along/s.length,0,1)
   const above=(msl-elevation)*.3048
   if(above>340||above< (f.geo==null?-170:-42))continue
   const score=side+error*3+Math.max(0,-travel)*.012
   if(score>=best)continue
   best=score
   runway={airport:s.airport,end:reverse?s.he:s.le,elevation:Math.round(elevation),
    along:Math.round(travel),remaining:Math.max(0,Math.round(s.length-travel))}
  }
 }
 return runway
}
export function localHeights(f){
 const undulation=Math.round(meanSeaLevel(f.lat,f.lon)*100)/100
 const runway=matchRunway({...f,undulation})
 return runway?{undulation,runway}:{undulation}
}
