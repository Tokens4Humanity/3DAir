// Compare the finished Blender scene with the actual shipping glTF file.
// Blender is Z-up. glTF is Y-up, with the nose along the negative Z axis.
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {NodeIO,getBounds} from '@gltf-transform/core'
const built = JSON.parse(await readFile('.local/inspect/a320-built.json'))
const glb = (await new NodeIO().read('public/models/a320.glb')).getRoot()
const {min,max} = getBounds(glb.listScenes()[0])
const dims = max.map((v,i)=>v-min[i])
const check = (v,expected,note) => assert.ok(Math.abs(v-expected)<1e-4,note+' '+v+' vs '+expected)
const mm = v=>Number(v.toFixed(3))
const report = {blenderObjects:built.objects,exteriorMetres:{},fans:{}}
for(const [index,name] of ['span','length','heightInSavedPose'].entries()){
 const glbIndex = [0,2,1][index]
 check(dims[glbIndex],built.size[index],name)
 report.exteriorMetres[name]=mm(dims[glbIndex])
}
for(const side of ['Port','Starboard']){
 const fan = built.fans[side]
 const group=glb.listNodes().filter(n=>n.getName().startsWith('Rotor')&&n.getName().endsWith('.'+side))
 assert.equal(group.length,fan.members)
 const [x,y,z]=fan.pivot
 for(const n of group)n.getTranslation().forEach((v,i)=>check(v,[x,z,-y][i],n.getName()))
 const edge=group.find(n=>n.getName()==='RotorEdge.'+side)
 const points=edge.getMesh().listPrimitives()[0].getAttribute('POSITION')
 const angles=[]
 let radius=0
 for(let i=0;i<points.getCount();i++){
  const [u,v]=points.getElement(i,[])
  const r=Math.hypot(u,v)
  radius=Math.max(radius,r)
  if(r>.86)angles.push(Math.atan2(v,u))
 }
 angles.sort((a,b)=>a-b)
 const blades=angles.filter((a,i)=>a-(angles[i-1]??(angles.at(-1)-Math.PI*2))>.08).length
 assert.equal(blades,36)
 assert.equal(blades,fan.blades)
 check(radius,fan.radius,side+' fan radius')
 report.fans[side]={blades,radiusMetres:mm(radius),partsAtSharedAxis:group.length,lateralOffsetMetres:mm(x)}
}
check(built.fans.Port.pivot[0],-built.fans.Starboard.pivot[0],'lateral mirror')
for(const i of [1,2])check(built.fans.Port.pivot[i],built.fans.Starboard.pivot[i],'shaft alignment')
console.log(JSON.stringify(report))
