import {streetWidth,drawStreets} from './streets.js'
self.onmessage=async({data:grid})=>{
 try{
  const data=new Uint8Array(streetWidth*streetWidth*2)
  const tiles=[]
  for(let j=-1;j<2;j++)for(let i=-1;i<2;i++){
   const x=(grid.col+i+2048)%2048,y=grid.row+j
   if(y<0||y>=2048)continue
   tiles.push((async()=>{
    const r=await fetch('/api/roads?x='+x+'&y='+y,{signal:AbortSignal.timeout(15000)})
    if(!r.ok)throw Error('Streets unavailable')
    drawStreets(data,new Int16Array(await r.arrayBuffer()),i,j,grid)
    return r.headers.get('x-overture-release')
   })())
  }
  const versions=await Promise.all(tiles)
  self.postMessage({id:grid.id,data,release:versions[0]},[data.buffer])
 }catch{
  self.postMessage({id:grid.id,error:true})
 }
}
