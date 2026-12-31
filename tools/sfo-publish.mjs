// Adaptations to the LiveSFO fleet, 2026-12-26. GPL-2.0-or-later.
// Resolve redraws against the exact template, apply the source's surface fixes,
// leave geometry and paint in independent content-addressed files on disk.
import fs from 'node:fs'
import {exteriorOnly} from './exterior-filter.mjs'
import {triplePack} from './triple-pack.mjs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {meshopt} from '../.local/livesfo/converter/tools/fleet/gltf.mjs'
import {fitUV} from '../.local/livesfo/converter/tools/fleet/trace/atlas/a35k-qtr-rb.mjs'
import {placePanes,PANES} from '../.local/livesfo/converter/tools/fleet/panes.mjs'
import {splitPylon,SPLITS} from '../.local/livesfo/converter/tools/fleet/pylon.mjs'
import {refit,REFIT} from '../.local/livesfo/converter/tools/fleet/refit.mjs'
import {dropPlainParts,PLAIN_PARTS} from '../.local/livesfo/converter/tools/fleet/plainparts.mjs'
const read=f=>JSON.parse(fs.readFileSync(f))
const sha=b=>createHash('sha256').update(b).digest('hex')
const src='.local/livesfo/', hd='.local/hd/', dest='public/fleet/'
const source=read(src+'SERVED.json'),report=read(hd+'report.json'), MO=await meshopt()
// Resolve the ambiguous CRJ entry against the exact preserved upstream
// notice. Its separate documentation license does not apply to the meshes.
const crj=report.credits['preparation/CRJ700-family']
if(crj?.licences.includes('unknown')){
 const entry=crj.sources[0]
 const path=src+'library/sfo-aircraft-library/assets/airliners/'+entry.source+'/LICENSE'
 assert.equal(entry.rev,'4862db2fe6e4ebab817ccf387c63f847bcf49c5a')
 assert.equal(sha(fs.readFileSync(path)),'9f2ea023bb32f950ae91990487ea9f3d63263851bd77bac5fd01a82419421d90')
 crj.licences=[entry.licence='gpl-2.0-or-later']
 entry.evidence='Upstream LICENSE explicitly covers models, textures, markup and scripts under GPL v2 or later. Docs/ has separate GFDL terms.'
}
for(const x of ['a','t','g'])fs.mkdirSync(dest+x,{recursive:true})
const types=structuredClone(report.types),aircraft={},references={},issues=[]
const typeOf={}
for (const [t,airlines] of Object.entries(types))for (const [op,k] of Object.entries(airlines))typeOf[k]=[t,op]
// Additional builds and special paint jobs only selected by an explicit registration or in the inspector.
Object.assign(typeOf,{
 'a320-delta':['A320','DAL'],'a320-jetblue':['A320','JBU'],'a320-united-friend-ship':['A320','UAL'],
 'b738-current-american-aircal':['B738','AAL'],'b738-current-united-star-alliance':['B738','UAL'],
 'a35k-philippine-airlines-85-years':['A35K','PAL']
})
function put(dir,extension,data){
 const name=dir+'/'+sha(data).slice(0,16)+extension
 if(!fs.existsSync(dest+name))fs.writeFileSync(dest+name,data)
 return name
}
// Slots with an independent airline wrap. Other textured slots (e.g. tyres,
// the turbine intake and windshield) stay in place when the paint is removed.
function markCoating(g){
 const af=g.extras.livesfo.airframe
 for(const m of g.materials){
  const tx=m.pbrMetallicRoughness?.baseColorTexture
  const i=tx!=null?g.textures[tx.index].source:-1
  const name=g.images[i]?.name||''
  if(/^door_handles/i.test(name)){m.alphaMode='MASK';m.alphaCutoff=.12}
  const kit=/^a(319|320|321|20n|21n)$/.test(af)?i===3||name==='texneo':
   /^a22/.test(af)?/^(delta|breeze|air-canada|cs100|cs300|engines-)/i.test(name):
   /^b7(37|38|39|52|53|62|63)/.test(af)?/^(?:ASA|UAL|DAL|FDX|AAL|SWA|RYR|N\d|CFG|ABX|FR8|FIN$)/i.test(name):
   /^(?:KAL-cargo|Airzeta|HAL|G-XLE|AFR[13458]|BAW|TAP|CSN|PAL|UAL|SWR|DLH|ACA|THY|AIC|KLM|ANZ|CPA|EVA|JAL|ANA|CAL|ZIP|DAL|JBU|AZU|FJI|AMX|AV[A-Z]|FDX|KAL|LOT|AAR|VIR)/i.test(name)
  if(kit||/^(?:Fuselage paint|Tail markings|RB211|pw_extra|ge_extra|343_blank)/i.test(name)||/authored-color|body-color|nacelle.*color|wingtip.*color|fin-roundel/i.test(name)||/painted (nacelle|wingtip)/i.test(m.name))m.extras={...m.extras,coating:1}
 }
}
function metadata(k,a,g,t,op,files,rev){
 const ex=g.extras.livesfo
 const d=ex.dims
 const tris=g.nodes[0].children.flatMap(i=>g.meshes[g.nodes[i].mesh].primitives).reduce((s,p)=>s+g.accessors[p.indices].count/3,0)
 const size=files.reduce((s,n)=>s+fs.statSync(dest+n).size,0)
 references[k]={selector:a.selector,credits:a.credits,source:rev?.template,livery:rev?.livery,from:rev?.from,photos:rev?.photos,licence:rev?.licence}
 return {path:files[0],af:a.airframe,type:t,op,label:a.label,span:d.span,length:d.L,tris,size,special:a.special||undefined,repaint:rev?true:undefined}
}
async function publish(k,rev){
 const a=report.assets[rev?rev.template:k]
 assert(a,'Missing template for '+k)
 const g=read(hd+a.gltf),ex=g.extras.livesfo
 const [type,op]=rev?[rev.type,rev.airline]:typeOf[k]||[]
 assert(type&&op,'Missing ICAO mapping '+k)
 let bin=fs.readFileSync(hd+'a/'+g.buffers[0].uri)
 const changed={}
 if(rev){
  const name='.local/m-source/'+k+'.gltf'
  const provenance=fs.readFileSync(name)
  assert(Object.values(source.assets[k].files).includes(sha(provenance)),'Wrong upstream signature '+k)
  const ref=JSON.parse(provenance)
  const names=g.images.map(i=>i.name),before=ref.images.map(i=>i.name)
  // Removing the original 757's forward glow cards moves the light texture
  // to the end of the ordered list. Remap the remaining named images exactly.
  const reorder=k==='b753-dal-rb'
  if(reorder){
   assert.equal(new Set(names).size,names.length)
   assert.deepEqual(names.toSorted(),before.toSorted())
  }else assert.deepEqual(names,before,'UV slot layout differs '+k)
  ex.selector='3dair/'+k
  ex.livery=ref.extras.livesfo.livery
  ex.credits.photoSources=rev.photos
  for(const image of rev.source){
   const slot=+image.match(/-(\d+)\.png$/)[1]
   assert(g.images[slot]&&image.startsWith('reverse/'+k+'-'))
   changed[reorder?names.indexOf(before[slot]):slot]=src+image
  }
  const pair=type+'|'+op,uses=step=>source.steps[step].made.includes(k)
  if(uses('uv'))bin=await fitUV(g,bin)
  if(uses('nacelle')){
   for(const m of g.materials){
    const p=m.pbrMetallicRoughness
    if(p?.baseColorTexture)continue
    const base=ref.materials.find(t=>t.name===m.name)?.pbrMetallicRoughness?.baseColorFactor
    if(base&&JSON.stringify(p.baseColorFactor)!==JSON.stringify(base)){p.baseColorFactor=base;m.extras={...m.extras,coating:1}}
   }
  }
  if(uses('pylon'))bin=splitPylon(g,bin,MO,SPLITS[pair]).bin
  if(uses('plain-parts'))bin=dropPlainParts(g,bin,MO,PLAIN_PARTS[rev.template]).bin
  if(uses('refit'))bin=refit(g,bin,MO,REFIT[pair],{g,bin}).bin
  if(uses('panes'))bin=placePanes(g,bin,MO,PANES[pair]).bin
 }
 markCoating(g);bin=triplePack(g,bin,MO);bin=exteriorOnly(g,bin,changed)
 assert.equal(g.buffers[0].byteLength,bin.length,k)
 const files=[put('g','.bin',bin)]
 g.buffers[0].uri='../'+files[0]
 for(const [i,t] of (g.images||[]).entries()){
  const b=fs.readFileSync(changed[i]||hd+'a/'+t.uri)
  assert(b.readUInt32BE(0)===0x89504e47,'Not PNG '+t.uri)
  const file=put('t','.png',b)
  files.push(file)
  t.uri='../'+file
 }
 g.asset.generator+=' + 3Dair exterior build'
 files.unshift(put('a','.gltf',Buffer.from(JSON.stringify(g))))
 aircraft[k]=metadata(k,a,g,type,op,files,rev)
 if(rev)(types[type]??={})[op]??=k
}
for(const k of Object.keys(report.assets))await publish(k)
for(const [k,v] of Object.entries(source.reverse))try{await publish(k,v)}catch(e){issues.push([k,e.message]);console.error(k,e.message.slice(0,160))}
for(const k in source.assets)if(!aircraft[k]&&!source.reverse[k])issues.push([k,'No verified export'])
const index={version:1,types,aircraft}
fs.writeFileSync('public/data/detail.json',JSON.stringify(index))
fs.writeFileSync(dest+'credits.json',JSON.stringify({name:'3Dair exterior fleet',build:'2026-12-26',source:'https://github.com/LiveSFO/fleet-source/releases/tag/index-2026-12-25',changes:'Built from GPL source with Blender 5.2.6. Source-resolution PNG textures, retained mesh detail, exterior scene filtering, corrected UVs, procedural material and lighting changes. Credit for photo-derived paints below.',packages:report.credits,aircraft:references},null,2))
fs.writeFileSync('.local/inspect/hd-issues.json',JSON.stringify(issues,null,2))
console.log('Types',Object.keys(types).length,'paint/model matches',Object.values(types).reduce((s,t)=>s+Object.keys(t).length,0),'builds',Object.keys(aircraft).length,'issues',issues.length)
if(issues.length)process.exitCode=1
