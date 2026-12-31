import {ALL_EXTENSIONS} from '@gltf-transform/extensions'
import {test} from 'node:test'
import fs from 'node:fs/promises'
import path from 'node:path'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {NodeIO,getBounds} from '@gltf-transform/core'
import {fleet,alternateExteriors} from '../src/catalog.js'
const lib=JSON.parse(await fs.readFile('public/data/catalog.json'))
const labels=Object.values(fleet).map(v=>v[0]).concat(Object.keys(alternateExteriors))
test('767-400ER cabin glazing has one row on each side and a separate night mask',async()=>{
 const doc=await new NodeIO().read('public/models/b764.glb')
 const parts=doc.getRoot().listMeshes().flatMap(m=>m.listPrimitives())
 const named=name=>parts.find(p=>p.getMaterial().getName()===name)
 const glazing=named('3DA.Cabin glazing'),glass=glazing.getMaterial()
 assert.ok(glass.getBaseColorTexture()&&glass.getEmissiveTexture())
 assert.notEqual(glass.getBaseColorTexture(),glass.getEmissiveTexture())
 assert.equal(named('B764 windshield glass').getIndices().getCount(),36)
 const rows=[[],[]]
 for(const i of new Set(glazing.getIndices().getArray())){
  const [x,y,z]=glazing.getAttribute('POSITION').getElement(i,[])
  assert.ok(Math.abs(x)>2.25&&y>=4.10&&y<4.66)
  assert.ok(glazing.getAttribute('TEXCOORD_0').getElement(i,[]).every(t=>t>=0&&t<=1))
  rows[+(x>0)].push(z)
 }
 for(const row of rows){
  row.sort((a,b)=>a-b)
  const starts=row.filter((z,i)=>!i||z-row[i-1]>.201)
  assert.equal(starts.length,57)
  assert.ok(starts.every((z,i)=>!i||z-starts[i-1]<2.1))
 }
 for(const op of ['UAL','DAL']){
  const {width,height}=await sharp('public/paint/b764/'+op+'.webp').metadata()
  assert.deepEqual([width,height],[4096,4096])
 }
})
test('catalog has one real file per primary type or listed alternate',async()=>{
 assert.ok(labels.length>=50)
 assert.deepEqual(labels.sort(),Object.keys(lib.aircraft).sort())
 const models=(await fs.readdir('public/models')).filter(f=>f.endsWith('.glb')).map(f=>path.basename(f,'.glb'))
 assert.deepEqual(models.sort(),labels.sort())
 for(const id of Object.keys(lib.paint))assert.ok(lib.aircraft[id])
})
test('every exterior is glTF 2, dimensionally consistent and has its paint material',async()=>{
 const io=new NodeIO().registerExtensions(ALL_EXTENSIONS)
 for(const [key,cfg] of Object.entries(lib.aircraft)){
  const file=await fs.readFile('public/models/'+key+'.glb')
  assert.equal(file.byteLength,cfg.bytes,key)
  assert.equal(file.readUInt32LE(4),2,key);assert.equal(file.readUInt32LE(8),cfg.bytes,key)
  const doc=await io.readBinary(file)
  const root=doc.getRoot()
  const {min,max}=getBounds(root.listScenes()[0])
  for(let i=0;i<3;i++)assert.ok(Math.abs((max[i]-min[i])-cfg.size[i])<.003,key)
  assert.ok(root.getAsset().copyright?.includes('GPL'),key)
  if(lib.paint[key])assert.ok(root.listMaterials().some(m=>m.getExtras().paint),key)
  const nodes=root.listNodes().filter(n=>n.getMesh())
  for(const n of nodes)assert.doesNotMatch(n.getName(),/^(?:passenger|interior|seat|carpet|galley|yoke|cockpit_inside|cockpitdoor|pilot$|lavatory)/i,key)
  if(cfg.rotors)assert.equal(nodes.filter(n=>n.getName().startsWith('Rotor')).length,cfg.rotors,key)
  if(key==='a320'){
   const names=root.listMaterials().map(m=>m.getName())
   for(const name of ['3DA.Fan cowl','3DA.Polished inlet','3DA.Windscreen','3DA.Cabin glazing','3DA.Acoustic liner'])assert.ok(names.includes(name),name)
   assert.ok(root.listMaterials().find(m=>m.getName()==='3DA.Windscreen').getBaseColorFactor()[0]<.05)
   assert.ok(nodes.filter(n=>n.getName().startsWith('Rotor')).length>=6)
  }
 }
})
test('all paint and engine maps resolve to WebP textures with pinned sources',async()=>{
 let count=0
 for(const [key,schemes] of Object.entries(lib.paint)){
  for(const [code,item] of Object.entries(schemes)){
   assert.match(code,/^[A-Z]{3}$/)
   assert.match(lib.sources[item.source],/^[a-f0-9]{40}$/)
   const file='public/paint/'+key+'/'+code
   for(const suffix of item.engine?['','-engine']:['']){
    const im=sharp(file+suffix+'.webp'),m=await im.metadata()
    assert.equal(m.format,'webp')
    assert.ok(m.width>=100&&m.height>=100)
    if(!suffix){assert.equal(m.width,item.width);assert.equal(m.height,item.height)}
    if(process.env.FULL_TEXTURE_TEST==='1')await im.resize(12,12).raw().toBuffer()
   }
   count++
  }
 }
 assert.ok(count>=300)
})
