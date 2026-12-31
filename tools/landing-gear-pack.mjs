// One compact request per missing undercarriage, including the door cuts.
// Do not merge nodes across an axle. A leg moves as a unit in the browser.
import {NodeIO} from '@gltf-transform/core'
import {EXTMeshoptCompression,KHRMeshQuantization} from '@gltf-transform/extensions'
import {joinPrimitives,prune,meshopt} from '@gltf-transform/functions'
import {MeshoptEncoder} from 'meshoptimizer'
import {createHash} from 'node:crypto'
import fs from 'node:fs/promises'
import assert from 'node:assert/strict'
const dir='.local/landing-gear/',dest='public/mechanisms/gear/'
await fs.mkdir(dest,{recursive:true})
const hash=b=>createHash('sha256').update(b).digest('hex')
const io=new NodeIO().registerExtensions([EXTMeshoptCompression,KHRMeshQuantization])
 .registerDependencies({'meshopt.encoder':MeshoptEncoder})
await MeshoptEncoder.ready
const keys=process.argv.slice(2)
if(!keys.length)keys.push('e170','e175','e190','e195',...Object.keys(JSON.parse(await fs.readFile('tools/landing-gear-spec.json','utf8'))))
for(const key of keys){
 assert.match(key,/^[a-z0-9]+$/)
 const spec=JSON.parse(await fs.readFile(dir+key+'.spec.json','utf8'))
 assert.equal(spec.key,key)
 assert.equal(spec.hash,hash(await fs.readFile('public/models/'+key+'.glb')))
 const doc=await io.read(dir+key+'.glb'),root=doc.getRoot()
 const groups=new Map()
 for(const n of root.listNodes()){
  const m=n.getMesh(),stroke=n.getExtras().stroke
  assert(spec.legs[stroke])
  assert.deepEqual(n.getTranslation(),[0,0,0])
  assert.deepEqual(n.getRotation(),[0,0,0,1])
  assert.deepEqual(n.getScale(),[1,1,1])
  for(const p of m.listPrimitives()){
   const id=stroke+'/'+p.getMaterial().getName()
   if(!groups.has(id))groups.set(id,{n,m,primitives:[]})
   groups.get(id).primitives.push(p)
  }
 }
 for(const {n,m,primitives}of groups.values())if(primitives.length>1){
  const first=primitives[0],joined=joinPrimitives(primitives)
  m.removePrimitive(first).addPrimitive(joined)
  for(const other of primitives.slice(1)){
   const parent=other.listParents().find(p=>p.propertyType==='Mesh')
   root.listNodes().find(obj=>obj.getMesh()===parent&&obj!==n).dispose()
  }
 }
 root.setExtras({landingGear:spec})
 await doc.transform(prune({keepExtras:true}),meshopt({encoder:MeshoptEncoder,level:'medium',quantizePosition:16,quantizeNormal:12}))
 const out=await io.writeBinary(doc)
 await fs.writeFile(dest+key+'.glb',out)
 console.log(key,Math.ceil(out.length/1024)+' KiB',root.listNodes().length,'draws')
}
const index={}
for(const f of (await fs.readdir(dest)).filter(k=>k.endsWith('.glb')).sort()){
 index[f.slice(0,-4)]=hash(await fs.readFile(dest+f)).slice(0,12)
}
await fs.writeFile('src/landing-gear-index.json',JSON.stringify(index,null,1)+'\n')
