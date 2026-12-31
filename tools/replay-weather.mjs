// Re-run when recording a new flight while the observation is still in the
// AWC archive. Keep the dated source links and attribution with each sample.
import fs from 'node:fs/promises'
import {metars} from '../server/observations.mjs'
import {greatCircle,replayAt} from '../src/motion.js'
const read=async s=>JSON.parse(await fs.readFile(s))
const out='public/data/conditions.json'
const all=await read(out).catch(()=>({}))
const args=process.argv.slice(2)
const list=args.length?args:['ual1558','baw6rb','dal988','dal1226','dal2702','dal1420','rpa5753','ual441']
for(let name of list){
 const {points:p}=await read('public/data/'+name+'.json')
 const low=k=>Math.min(...p.map(v=>v[k])),high=k=>Math.max(...p.map(v=>v[k]))
 const start=p[0].at,end=p.at(-1).at
 const b=[low('lat')-.4,low('lon')-.5,high('lat')+.4,high('lon')+.5]
 const {observations,url}=await metars(b,end,2)
 const samples=[],used=new Set()
 const length=greatCircle(p[0],p.at(-1)).km
 const count=Math.max(1,Math.ceil(length/45))
 for(let i=0;i<=count;i++){
  const f=replayAt(p,(end-start)*i/count)
  const key=f.lat.toFixed(2)+','+f.lon.toFixed(2)
  if(used.has(key))continue
  samples.push(f);used.add(key)
 }
 const q=new URLSearchParams({latitude:samples.map(f=>f.lat.toFixed(2)).join(','),longitude:samples.map(f=>f.lon.toFixed(2)).join(','),
    hourly:'cloud_cover_low,cloud_cover_mid,cloud_cover_high,wind_speed_10m,wind_direction_10m,visibility',
    start_date:new Date(start).toISOString().slice(0,10),end_date:new Date(end+36e5).toISOString().slice(0,10),timezone:'GMT',timeformat:'unixtime'})
 const href='https://api.open-meteo.com/v1/forecast?'+q
 const r=await fetch(href,{signal:AbortSignal.timeout(14000)})
 if(!r.ok)throw Error('Open-Meteo '+r.status+' '+(await r.text()).slice(0,110))
 const forecasts=[].concat(await r.json())
 const regional=forecasts.map(({hourly,elevation},i)=>{
  const f=samples[i]
  let slot=0
  for(let j=1;j<hourly.time.length;j++)if(Math.abs(hourly.time[j]-f.at/1000)<Math.abs(hourly.time[slot]-f.at/1000))slot=j
  return {at:f.at,lat:f.lat,lon:f.lon,elevation,current:Object.fromEntries(Object.entries(hourly).map(([k,list])=>[k,list[slot]]))}
 })
 const stations=observations.filter(v=>v.at<=end&&v.at>start-5400000&&p.some(f=>greatCircle(f,v).km<46))
 if(!stations.length)throw Error('No matching observation for '+name)
 all[p[0].call]={source:url,regionalSource:href,license:'Regional fields by Open-Meteo, CC BY 4.0. Observations from NOAA Aviation Weather Center.',observations:stations,regional}
 await fs.writeFile(out,JSON.stringify(all))
 console.log(name,stations.length,new Date(Math.max(...stations.map(m=>m.at))).toISOString(),regional.map(s=>[s.current.cloud_cover_low,s.current.cloud_cover_mid,s.current.cloud_cover_high]))
 await new Promise(r=>setTimeout(r,1500))
}
