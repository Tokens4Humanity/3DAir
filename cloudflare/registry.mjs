import {brazilian,correctedType,equipment} from '../server/equipment.mjs'

// Index lookups in batches. Reuse resolved technical records in this isolate,
// never promises, positions, individual flight selections or callsigns.
const faa="SELECT id AS key,reg,json_extract(plane,'$.code') AS code FROM airframes WHERE id IN (SELECT value FROM json_each(?))"
const anac="SELECT reg AS key,detail,asof FROM brazil WHERE reg IN (SELECT value FROM json_each(?))"
export function registry(db){
 if(!db)return flights=>flights
 const cache=new Map()
 async function read(sql,keys){
  if(!keys.size)return
  try{
   const {results}=await db.prepare(sql).bind(JSON.stringify([...keys])).all()
   const found=new Map(results.map(row=>[row.key,row]))
   const until=Date.now()+600000
   for(const key of keys){
    if(cache.size>=4096)cache.delete(cache.keys().next().value)
    cache.set(key,{row:found.get(key),until})
   }
  }catch{
   // Optional lookup. A registry outage must never hide a live flight.
  }
 }
 return async flights=>{
  const us=new Set(),br=new Set(),now=Date.now()
  for(const f of flights){
   if(/^A[A-F0-9]{5}$/.test(f.id)&&/^N[1-9][0-9]{0,4}[A-Z]{0,2}$/.test(f.reg)){
    if(!(cache.get(f.id)?.until>now))us.add(f.id)
   }else if(brazilian(f)&&!(cache.get(f.reg)?.until>now))br.add(f.reg)
  }
  await Promise.all([read(faa,us),read(anac,br)])
  return flights.map(f=>{
   const isBR=brazilian(f)
   const hit=cache.get(isBR?f.reg:f.id)
   if(!hit?.row||hit.until<=now)return f
   const row=hit.row
   if(!isBR)return correctedType(f,row.reg,row.code)
   try{
    const info=equipment(f,JSON.parse(row.detail),row.asof)
    if(info)return {...f,equipment:info}
   }catch{}
   return f
  })
 }
}
