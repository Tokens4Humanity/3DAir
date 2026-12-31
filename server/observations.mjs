// NOAA Aviation Weather Center. Keep a new report per station, with the
// observation time (rather than the file retrieval time) and explicit units.
import {meanSeaLevel} from 'egm96-universal'
const ua='3Dair/0.1 (local noncommercial flight viewer)'
const finite=Number.isFinite
export function station(m){
 if(!finite(m.lat)||!finite(m.lon)||!finite(m.obsTime)||!m.icaoId?.match(/^[A-Z0-9]{3,5}$/))return null
 const layers=(m.clouds??[]).filter(v=>['FEW','SCT','BKN','OVC','OVX'].includes(v.cover)&&finite(v.base)&&v.base>=0)
   .map(({cover,base})=>({cover,ft:base})).sort((a,b)=>a.ft-b.ft)
 const clear=['CLR','CAVOK','SKC','NSC'].includes(m.cover)||/(^| )(SKC|CLR|CAVOK|NSC)( |$)/.test(m.rawOb||'')
 const mi=parseFloat(m.visib)
 if(!layers.length&&!clear&&!finite(mi))return null
 return {code:m.icaoId,at:m.obsTime*1000,lat:m.lat,lon:m.lon,elevation:Math.round((m.elev||0)+meanSeaLevel(m.lat,m.lon)),
   layers,clear,visibility:finite(mi)?Math.round(mi*1609.344):null,minimum:String(m.visib).includes('+'),
   wx:(m.wxString??'').slice(0,20),...(finite(m.wdir)&&finite(m.wspd)?{direction:m.wdir,kt:m.wspd}:{})}
}
export async function metars(bounds,time,hours){
 const q=new URLSearchParams({format:'json',bbox:bounds.map(n=>n.toFixed(3)).join(',')})
 if(time)q.set('date',new Date(time).toISOString().slice(0,19)+'Z')
 if(hours)q.set('hours',hours)
 const url='https://aviationweather.gov/api/data/metar?'+q
 const res=await fetch(url,{headers:{'user-agent':ua},signal:AbortSignal.timeout(8500)})
 if(!res.ok)throw Error('Station observations unavailable ('+res.status+')')
 const entries=res.status===204?[]:await res.json()
 return {url,observations:entries.map(station).filter(Boolean)}
}
const live=new Map()
let lastQuery=0
export async function localStations(la,lo){
 const lat=Math.round(la*2)/2,lon=Math.round(lo*2)/2
 const dx=Math.min(8,.69/Math.max(.08,Math.cos(lat*Math.PI/180)))
 const key=lat+','+lon
 const now=Date.now(),prev=live.get(key)
 if(prev&&now-prev.at<600000)return prev.data
 if(now-lastQuery<1500)return prev?.data||{observations:[]}
 lastQuery=now
 const data=metars([Math.max(-90,lat-.69),Math.max(-180,lon-dx),Math.min(90,lat+.69),Math.min(180,lon+dx)])
    .then(({observations})=>({observations})).catch(()=>({observations:[]}))
 if(live.size>36)live.delete(live.keys().next().value)
 live.set(key,{at:now,data})
 return data
}
