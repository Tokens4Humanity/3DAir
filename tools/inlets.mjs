import {activeFleet} from './fleet-files.mjs'
import {MeshoptDecoder} from 'meshoptimizer'
import fs from 'node:fs/promises'
import path from 'node:path'
await MeshoptDecoder.ready
const output={},stats={},profiles={}
for(const [key,{record:d,g}] of await activeFleet()){
 const buffer=g.buffers[0].uri
 if(stats[buffer]){profiles[buffer.split('/').pop().split('.')[0]]=stats[buffer];continue}
 const info=g.extras.livesfo
 const fans=info.motions.map((m,i)=>({...m,i})).filter(m=>m.t==='s')
 const decoded={}
 const files=await Promise.all(g.buffers.map(v=>v.uri?fs.readFile(path.join('public/fleet',path.dirname(d.path),v.uri)):null))
 function getPos(prim){
  const a=g.accessors[prim.attributes.POSITION],v=g.bufferViews[a.bufferView],ext=v.extensions.EXT_meshopt_compression
  if(!decoded[a.bufferView]){
    const target=new Uint8Array(ext.count*ext.byteStride)
    const src=files[ext.buffer].subarray(ext.byteOffset||0,(ext.byteOffset||0)+ext.byteLength)
    MeshoptDecoder.decodeGltfBuffer(target,ext.count,ext.byteStride,src,ext.mode,ext.filter)
    decoded[a.bufferView]=new DataView(target.buffer)
  }
  const view=decoded[a.bufferView],values=[]
  const read=({5122:'getInt16',5123:'getUint16',5126:'getFloat32'})[a.componentType]
  const width=a.componentType===5126?4:2
  for(let i=0;i<a.count;i++)values.push([0,1,2].map(o=>view[read]((a.byteOffset||0)+i*v.byteStride+o*width,true)))
  return values
 }
 const engines=[]
 for(const m of fans){
  const parts=g.nodes.filter(n=>n.extras?.m?.includes(m.i))
  const pts=parts.flatMap(n=>g.meshes[n.mesh].primitives.flatMap(p=>getPos(p).map(v=>v.map((q,i)=>q*(n.scale?.[i]??1)+(n.translation?.[i]||0)-m.p[i]))))
  if(!pts.length)continue
  const radii=pts.map(v=>Math.hypot(v[0],v[1])).sort((a,b)=>a-b),zs=pts.map(v=>v[2]).sort((a,b)=>a-b)
  const r=radii[Math.floor(.995*pts.length)]
  const names=[...new Set(parts.flatMap(n=>g.meshes[n.mesh].primitives.map(p=>g.materials[p.material].name)))]
  engines.push({i:m.i,p:m.p,r:+r.toFixed(3),depth:[+zs[0].toFixed(3),+zs.at(-1).toFixed(3)],names})
 }
 const shafts=engines.filter((fan,i)=>fan.r>.69*Math.max(...engines.map(v=>v.r))&&!engines.slice(0,i).some(other=>Math.abs(other.p[0]-fan.p[0])<.64&&Math.abs(other.p[1]-fan.p[1])<.5))
 const measured=shafts.map(shaft=>({...shaft,bands:new Float32Array(24).fill(10)}))
 for(const n of g.nodes){
  if(n.mesh==null||n.extras?.m?.length)continue
  for(const prim of g.meshes[n.mesh].primitives){
   for(const v of getPos(prim)){
    const x=v[0]*(n.scale?.[0]??1)+(n.translation?.[0]??0),y=v[1]*(n.scale?.[1]??1)+(n.translation?.[1]??0),z=v[2]*(n.scale?.[2]??1)+(n.translation?.[2]??0)
    for(const {p,r,depth,bands} of measured){
     const u=(x-p[0])/r,v=(y-p[1])/r,d=(z-p[2]-(depth[1]+depth[0])*.5)/r
     if(d< -2.35||d>.22||u*u+v*v<.50||u*u+v*v>2.25)continue
     const ix=Math.floor((Math.atan2(v,u)/Math.PI+1)*12)%24
     bands[ix]=Math.min(bands[ix],d)
    }
   }
  }
 }
 const round=v=>Math.round(v*10000)/10000
 const shapes=measured.map(({p,r,depth,bands})=>{
  const mid=(depth[1]+depth[0])*.5,values=[...bands].filter(v=>v<1).sort((a,b)=>a-b)
  const lip=values[Math.floor(values.length*.25)]??-1
  let a=0,b=0,count=0,avg=0
  for(let i=0;i<24;i++)if(Math.abs(bands[i]-lip)<.38){
   const angle=((i+.5)/12-1)*Math.PI
   a+=Math.cos(angle)*(bands[i]-lip);b+=Math.sin(angle)*(bands[i]-lip)
   count++;avg+=bands[i]
  }
  return [p[0],p[1],p[2]+mid,r,depth[1]-mid,count?avg/count:lip,count?2*a/count:0,count?2*b/count:0].map(round)
 })
 stats[buffer]=shapes
 profiles[buffer.split('/').pop().split('.')[0]]=shapes
 if(output[d.af])continue
 output[d.af]=engines
 console.log(d.af,shapes[0].slice(3).join(' '))
}
await fs.writeFile('.local/inspect/engines.json',JSON.stringify(output,null,2))

await fs.writeFile('src/fan-geometry.json',JSON.stringify(profiles))
