import {makeWaterMask} from './shore-grid.js'
async function get(id){
 const res=await fetch('/data/shore/'+id,{signal:AbortSignal.timeout(8500)})
 if(!res.ok)throw Error('Missing shoreline file')
 return res
}
async function cell(id){
 const response=await get(id+'.bin')
 const stream=response.body.pipeThrough(new DecompressionStream('gzip'))
 return new Uint8Array(await new Response(stream).arrayBuffer())
}
self.onmessage=async({data:grid})=>{
 try{
  const result=await makeWaterMask(grid,await (await get('index.json')).json(),cell)
  self.postMessage(result,result.mask?[result.mask.buffer]:[])
 }catch{self.postMessage({kind:'error'})}
}
