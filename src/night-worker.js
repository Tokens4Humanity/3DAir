import {makeNightAtlas} from './night-grid.js'
let maps
const get=async path=>{
 const r=await fetch('/data/'+path,{signal:AbortSignal.timeout(12000)})
 if(!r.ok)throw Error('Night data unavailable')
 return r
}
async function cell(db,k){
 const r=await get(db+'/'+k+'.bin')
 return new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
}
self.onmessage=async({data:grid})=>{
 try{
  maps??=Object.fromEntries(await Promise.all(['night','coasts'].map(async db=>[db,await (await get(db+'/index.json')).json()])))
  const data=await makeNightAtlas(grid,maps,cell)
  self.postMessage({id:grid.id,data},[data.buffer])
 }catch{
  maps=null
  self.postMessage({id:grid.id,error:true})
 }
}
