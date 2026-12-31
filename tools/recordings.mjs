import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {normalize} from '../server/traffic.mjs'
import {diff,clamp} from '../src/motion.js'
// Pinned ODbL excerpts of airborne reports. Keep flight IDs tied to their UTC
// dates. The source endpoints are rolling, so future rebuilds must use the
// checked-in excerpts or supply new recording dates and source traces.
const source=[
 ['adda23-full','DAL1226','21:12:00','21:21:50','Atlanta · Runway approach'],
 ['a69f88-full','DAL2702','20:49:00','20:56:04','New York · JFK approach'],
 ['a69f88-full','DAL1420','14:09:00','14:18:42','Colorado Rockies'],
 ['a1c7e4-full','UAL1558','16:26:49','16:47:45','San Francisco to the Sierra Nevada'],
 ['407f2d','BAW6RB','21:04:24','21:12:07','Philadelphia approach'],
 ['ac159a-1227','RPA5753','12:44:34','12:50:46','Hudson River · Manhattan','2026-12-27'],
 ['a9178d-1227-full','UAL441','12:40:00','12:46:37','Newark · Runway approach','2026-12-27']
]
for (const [file,call,from,until,region,day='2026-12-26'] of source){
 if(process.argv.length>2&&!process.argv.slice(2).includes(call))continue
 const buf=fs.readFileSync('.local/traces/'+file+'.json')
 const r=JSON.parse(buf[0]===31?gunzipSync(buf):buf)
 const time=t=>Date.parse(day+'T'+t+'Z')
 const points=[]
 let last,category
 for(const x of r.trace){
  const at=Math.round((x[0]+r.timestamp)*1000),s=x[8]
  if(s?.category)category=s.category
  if(s?.flight?.trim())last=s.flight.trim()
  if(at<time(from)||at>time(until)||last!==call||x[3]==='ground')continue
  if(!Number.isFinite(x[4])||!Number.isFinite(x[5]))continue
  if(points.length&&at-points.at(-1).at<300)continue
  const p=normalize({hex:r.icao,r:r.r,t:r.t,category,flight:last,lat:x[1],lon:x[2],track:x[5],true_heading:s?.true_heading,gs:x[4],baro_rate:x[7],geom_rate:x[11],alt_baro:x[3],alt_geom:x[10]},at)
  if(p)points.push(p)
 }
 for(let i=0;i<points.length;i++){
  const p=points[i],a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)]
  const seconds=(b.at-a.at)/1000
  if(!seconds||seconds>75)continue
  p.turn=clamp(diff(a.track,b.track)/seconds,-3,3)
  p.roll=+clamp(Math.atan(p.turn*Math.PI/180*p.gs*.514444/9.80665)*180/Math.PI,-32,32).toFixed(2)
 }
 if(points.length<10||points.some((p,i)=>i&&p.at-points[i-1].at>55000))throw Error('Insufficient continuous track for '+call)
 console.log(call,points[0].reg,points.length,points[0].geo,points.at(-1).geo,Math.round((points.at(-1).at-points[0].at)/1000))
 fs.writeFileSync('public/data/'+call.toLowerCase()+'.json',JSON.stringify({source:'https://api.adsb.lol/1/trace/'+(file.endsWith('full')?'full':'recent')+'/'+r.icao,license:'ODbL-1.0',region,points}))
}
