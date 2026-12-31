import {NodeIO,getBounds} from '@gltf-transform/core'
import fs from 'node:fs/promises'
import {prune,dedup} from '@gltf-transform/functions'
const io=new NodeIO()
const model=await io.read('.local/inspect/a320-detail.glb')
const root=model.getRoot()
// New flush window assemblies close all 80 polygonal holes. Remove
// the archival glazing insert to prevent coplanar glints in close-ups.
const windows=root.listNodes().find(n=>n.getName().startsWith('Exterior windows 3DA.Cabin glazing'))
if(windows){
 const body=root.listNodes().find(n=>n.getName().startsWith('A320 Airframe')).getMesh()
 for(const p of body.listPrimitives())if(p.getMaterial()?.getName()==='3DA.Cabin glazing')body.removePrimitive(p)
}
for(const m of root.listMaterials())m.setDoubleSided(true)
const mechanism=JSON.parse(await fs.readFile('.local/inspect/a320-motion.json'))
const moving=root.listNodes().filter(n=>n.getExtras().m)
if(moving.length<58||moving.some(n=>n.getExtras().m.some(i=>!mechanism.motions[i])))throw Error('Missing A320 motion records')
// Keep the fuselage at the original altitude regardless of the pose in the file.
const reference=root.listNodes().filter(n=>n.getMesh()&&!n.getExtras().internal).map(n=>getBounds(n))
const low=Math.min(...reference.map(b=>b.min[1])),high=Math.max(...reference.map(b=>b.max[1]))
mechanism.referenceCenterY=low+(high-low)*.348
root.setExtras({mechanism})
root.getAsset().copyright='FlightGear / FGMEMBERS and FR24 contributors, GPL v2. 3Dair fin correction, external details and CFM56 rebuild, animated gear and flaps 2026-12-26.'
await model.transform(dedup({keepUniqueNames:true}),prune({keepAttributes:true}))
if(!root.listMaterials().some(m=>m.getName()==='3DA.Fan cowl')||root.listMaterials().length<15)throw Error('Missing exterior materials')
await io.write('public/models/a320.glb',model)
const path='public/data/catalog.json'
const lib=JSON.parse(await fs.readFile(path))
const {min,max}=getBounds(root.listScenes()[0])
lib.aircraft.a320={size:max.map((a,i)=>+(a-min[i]).toFixed(4)),triangles:root.listMeshes().reduce((s,m)=>s+m.listPrimitives().reduce((a,p)=>a+(p.getIndices()?.getCount()||p.getAttribute('POSITION').getCount())/3,0),0),bytes:(await fs.stat('public/models/a320.glb')).size,animated:true,detail:'CFM56 exterior with gear and flaps, nominal 37.57 × 34.10 m at runtime'}
await fs.writeFile(path,JSON.stringify(lib,null,2))
console.log(lib.aircraft.a320)
