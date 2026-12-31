import {combineFixed} from './combine.mjs'
/** Local reference lofts. Preserve the GPL source trail and measured geometry. */
import fs from 'node:fs/promises'
import {NodeIO,getBounds} from '@gltf-transform/core'
import {ALL_EXTENSIONS} from '@gltf-transform/extensions'
import {transformMesh,dedup,prune} from '@gltf-transform/functions'
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS)
const read=async s=>JSON.parse(await fs.readFile(s))
const library='.local/livesfo/library/sfo-aircraft-library/assets/airliners/'
const profiles=await read(library+'reference-jet-profiles.json')
for(const spec of (await fs.readdir('assets/profiles')).sort())if(spec.endsWith('.json'))profiles[spec.slice(0,-5)]=await read('assets/profiles/'+spec)
const file='public/data/catalog.json'
const lib=await read(file)
const ops={delta:['DAL'],netjets:['EJA','NJE','NJU'],flexjet:['LXJ','FJO','FLJ'],vistajet:['VJT','VJS'],'vista-america':['VJA'],'jet-access':['JXA']}
const types={},refs={}
const v=([x,y,z])=>[-z,y,x]
const round=n=>+n.toFixed(5)
const rotation=[0,0,1,0, 0,1,0,0, -1,0,0,0, 0,0,0,1]
const names={'Belly coating':'belly','Fuselage paint':'body','Tail paint and markings':'fin','Winglet paint':'tip','Nacelle paint':'engine','Wing skin':'wing','Gloss painted composite':'white'}
for(const [key,profile] of Object.entries(profiles)){
 if(key==='e295')continue
 const dir='.local/profiles/'+key+'/'
 const rig=await read(dir+'exports/base.rig.json')
 const rawLights=await read(dir+'lights.json')
 const lights=rawLights.map(l=>({p:v(l.position),k:l.kind,col:l.color==='red'?[1,.05,.03]:l.color==='green'?[.025,1,.26]:[1,.965,.87]}))
 const motions=[],paths={}
 for(const m of rig.motions){
  if(!['gear','fans','flaps','slats'].includes(m.control))continue
  const motion={c:m.control,t:m.type[0],p:v(m.center),a:v(m.axis),d:m.spinDirection,f:m.factor,o:m.offset}
  if(m.interpolation?.length)motion.ip=m.interpolation.flat()
  const index=motions.push(motion)-1
  for(const name of m.targetPartIds)(paths[name]??=[]).push(index)
 }
 const doc=await io.read(dir+'exports/base.glb')
 const root=doc.getRoot()
 for(const mesh of root.listMeshes())transformMesh(mesh,rotation)
 for(const node of root.listNodes()){
  const info=node.getExtras(),id=info.sourcePartId
  if(!id)continue
  const extras={part:id}
  if(rig.gearInternalPartIds.includes(id))extras.internal=true
  if(paths[id]){extras.m=paths[id];delete paths[id]}
  node.setExtras(extras)
  // The aft cowling has independent UVs. Keep registrations on forward shells.
  if(/fixed aft nacelle/i.test(id)){
   const primitive=node.getMesh().listPrimitives()[0]
   primitive.setMaterial(root.listMaterials().find(m=>m.getName()==='Gloss painted composite'))
  }
 }
 if(Object.keys(paths).length)throw Error('Missing moving parts '+Object.keys(paths).join(','))
 for(const m of root.listMaterials()){
  const name=m.getName(),extras=m.getExtras()
  const zone=names[name.replace(/\.\d{3}$/,'')]
  if(zone)m.setExtras({zone})
  if(extras.cockpitGlazing)m.setExtras({glaze:true})
  if(extras.cabinWindow)m.setExtras({cabin:true})
 }
 root.getAsset().copyright='3Dair local reference exterior. Measured profiles and GPL generator from LiveFly.net / LiveSFO corresponding source. Check individual terms before sharing.'
 combineFixed(doc)
 await doc.transform(dedup(),prune({keepAttributes:true}))
 const {min,max}=getBounds(root.listScenes()[0])
 const size=max.map((n,i)=>round(n-min[i]))
 const [span,H,L]=size
 if(Math.abs(span-profile.dimensions.span)>.25||Math.abs(L-profile.dimensions.length)>.26)throw Error('Dimension discrepancy '+key+' '+size)
 const coats={},operators={}
 for(const {id,paint} of profile.liveries){
  if(!ops[id])continue
  const {base,fin,winglet,bands,finBands,wing}=paint
  coats[id]={base,fin,winglet,bands,finBands,wing}
  for(const op of ops[id])operators[op]=id
 }
 const meta={motions,airframe:key,dims:{L,H,span},lights,stock:true,profile:profile.profile,coats}
 root.setExtras({air3d:meta})
 let triangles=0
 for(const n of root.listNodes())for(const p of n.getMesh()?.listPrimitives()||[])triangles+=(p.getIndices()?.getCount()||p.getAttribute('POSITION').getCount())/3
 const bytes=await io.writeBinary(doc)
 await fs.writeFile('public/models/'+key+'.glb',bytes)
 lib.aircraft[key]={size,triangles,bytes:bytes.byteLength,source:'reference-jet-profiles',rotors:0,animated:true,profiles:operators}
 types[key.toUpperCase()]=[key,profile.label.split(' · ')[0]]
 refs[key.toUpperCase()]={type:profile.label,reference:profile.source,dimensions:profile.dimensions,limitations:profile.notes,operators}
 console.log(key,triangles,bytes.length,size,lights.length,'lights')
}
const credit={source:'https://github.com/LiveSFO/fleet-source/releases/tag/index-2026-12-25',profile:'reference-jet-profiles.json',hash:'8a58af674750ddd5c0c3a0774d5a050fd704a573a4eed7762144b5dfd58e3950',notice:'Source files identified in the LiveFly.net E195-E2 GPL-2.0-or-later notice. Local study from measured sections, independent neutral finishes and browser registration. These additional models are not part of the 204 published liveries. Review mixed-source terms and individual rights before redistribution.',types:refs}
await fs.writeFile('public/data/reference-credits.json',JSON.stringify(credit,null,2))
await fs.writeFile('src/profiles.js','// Generated by tools/profiles-pack.mjs. See public/data/reference-credits.json.\nexport const profiles='+JSON.stringify(types,null,1)+'\n')
await fs.writeFile(file,JSON.stringify(lib))
