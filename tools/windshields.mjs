import {NodeIO} from '@gltf-transform/core'
import * as T from 'three'
import fs from 'node:fs/promises'

// The four NG models use the same open six-window frame. Read the inner
// perimeter of every pane from the original mesh, in its own coordinate
// system. No need for opaque internal walls or cockpit geometry.
const panes=[[1,2,11,8],[3,4,22,6],[13,14,12,18,19,37,38,39,40,41,16,15],
 [23,24,28,29,30,32,33,36,35,34,26,25],[42,43,44,45,46,54,55,53,52,51,49,48],[59,60,61,71,70,69,68,67,66,64,63,58]]
const io=new NodeIO()
const lib=JSON.parse(await fs.readFile('public/data/catalog.json'))
// The -800 conversion uses a permuted axis system and splits the rim at
// triangle boundaries. Match its actual vertices by position against the -700.
const findRim=root=>root.listMeshes().flatMap(m=>m.listPrimitives()).find(p=>p.getIndices()?.getCount()===240)
function points(v){return Array.from({length:v.getCount()},(_,i)=>v.getElement(i,[]))}
function bounds(p){return [0,1,2].map(j=>[Math.min(...p.map(v=>v[j])),Math.max(...p.map(v=>v[j]))])}
function match(ref,coords){
 const a=bounds(ref),b=bounds(coords)
 return ref.map(p=>{
  const q=p.map((v,i)=>b[i][0]+(v-a[i][0])/(a[i][1]-a[i][0])*(b[i][1]-b[i][0]))
  const errors=coords.map(r=>Math.hypot(...q.map((v,i)=>v-r[i])))
  const min=Math.min(...errors)
  if(min>.0002)throw Error('Missing matching windshield vertex')
  return coords[errors.indexOf(min)]
 })
}
const ref=findRim((await io.read('public/models/b737.glb')).getRoot())
for(const key of ['b736','b737','b738','b739']){
 const path='public/models/'+key+'.glb',doc=await io.read(path),root=doc.getRoot()
 if(root.listMaterials().some(m=>m.getName()==='NG windshield glass'))continue
 const mesh=root.listMeshes().find(m=>m.listPrimitives().some(p=>p.getIndices()?.getCount()===240))
 const rim=mesh.listPrimitives().find(p=>p.getIndices()?.getCount()===240)
 const v=rim.getAttribute('POSITION')
 if(v.getCount()!==(key==='b738'?240:72)||!rim.getMaterial().getName().startsWith('ac3dmat13'))throw Error('Unexpected mesh '+key)
 const mapped=key==='b738'
 const coords=mapped?match(points(ref.getAttribute('POSITION')).map(([x,y,z])=>[z,x,y]),points(v)):points(v)
 const indices=(mapped?ref:rim).getIndices().getArray(),edges=new Map()
 const edge=(a,b)=>a>b?b+'/'+a:a+'/'+b
 for(let i=0;i<indices.length;i+=3)for(let j=0;j<3;j++){
  const e=edge(indices[i+j],indices[i+(j+1)%3])
  edges.set(e,(edges.get(e)||0)+1)
 }
 const pts=[],nor=[]
 const glass=doc.createMaterial('NG windshield glass').setBaseColorFactor([.015,.031,.056,1]).setMetallicFactor(.44).setRoughnessFactor(.158).setDoubleSided(true).setExtras({glaze:true})
 const buffer=root.listBuffers()[0]
 for(const ring of panes){
  if(ring.some((k,i)=>edges.get(edge(k,ring[(i+1)%ring.length]))!==1))throw Error(key+' unexpected windshield edge')
  const loop=ring.map(i=>new T.Vector3().fromArray(coords[i]))
  const center=loop.reduce((a,b)=>a.add(b),new T.Vector3()).divideScalar(ring.length)
  const n=loop.reduce((sum,p,i)=>sum.add(p.clone().sub(center).cross(loop[(i+1)%ring.length].clone().sub(center))),new T.Vector3()).normalize()
  if((mapped?n.x:n.z)>0){n.negate();loop.reverse()}
  for(let i=0;i<loop.length;i++){
   for(const p of [center,loop[i],loop[(i+1)%loop.length]]){
    pts.push(...p.toArray())
    nor.push(...n.toArray())
   }
  }
 }
 const attr=values=>doc.createAccessor().setBuffer(buffer).setType('VEC3').setArray(new Float32Array(values))
 const prim=doc.createPrimitive().setMaterial(glass).setAttribute('POSITION',attr(pts)).setAttribute('NORMAL',attr(nor))
 mesh.addPrimitive(prim)
 await io.write(path,doc)
 const rec=lib.aircraft[key];rec.triangles+=pts.length/9;rec.bytes=(await fs.stat(path)).size
 rec.glazing={panes:6,source:'FlightGear windshield frame, 3Dair exterior inserts'}
 console.log(key,pts.length/9,'triangles in 6 panes')
}
await fs.writeFile('public/data/catalog.json',JSON.stringify(lib))
