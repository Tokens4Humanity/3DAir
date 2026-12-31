import {airlines} from '../src/catalog.js'
import fs from 'node:fs/promises'
import {setTimeout as delay} from 'node:timers/promises'
// Query only codes supported by this viewer. Never request the full registry.
const target='public/data/airlines.json'
const existing=await fs.readFile(target,'utf8').then(JSON.parse).catch(()=>({}))
const database={}
for(const icao of Object.keys(airlines)){
 if(existing[icao]&&!process.argv.includes('--refresh')){database[icao]=existing[icao];continue}
 try {
  const r=await fetch('https://api.adsbdb.com/v0/airline/'+icao,{signal:AbortSignal.timeout(6000)})
  if(r.status===429)throw Error('Rate limited')
  const rows=(await r.json()).response
  const row=Array.isArray(rows)?rows.find(a=>a.icao===icao):undefined
  if(row?.iata?.length===2)database[icao]=row.iata
  if(!database[icao])console.warn('No two-character code for',icao)
 }catch(e){console.warn(icao,e.message);if(e.message==='Rate limited')throw e}
 await delay(240)
}
console.log(Object.keys(database).length,'operator mappings')
if(Object.keys(database).length>20)await fs.writeFile(target,JSON.stringify(database,null,2))
