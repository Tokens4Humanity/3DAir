import {NodeIO} from '@gltf-transform/core'
import fs from 'node:fs'
import {createHash} from 'node:crypto'
import test from 'node:test'
import assert from 'node:assert/strict'
import {identity} from '../src/catalog.js'
import {wraps,findWrap} from '../src/wrap-index.js'
import {studioURL} from '../src/library-link.js'
import {deltaOperator} from '../src/lettering.js'
import {hangarIndex,fromParams} from '../src/hangar-index.js'
import {orbitDelta,arrowDelta} from '../src/drag.js'
import {WheelAim,panAnchor} from '../src/zoom.js'
import {lens,maxZoom,maxDetail,detailLimit} from '../src/view.js'
import {Vector3,PerspectiveCamera,Group} from 'three'
const read=k=>JSON.parse(fs.readFileSync('public/data/'+k+'.json'))
const lib=read('catalog'),hd=read('detail'),names=read('kit-names')
lib.detail=hd
const frames=hangarIndex(lib,hd,names)
test('Delta Connection on-door operators follow the exact verified aircraft into the library',()=>{
 const tails=read('tails')
 for(const [type,reg,op] of [['E170','N878RW','RPA'],['E75L','N210JQ','RPA'],['CRJ9','N906XJ','EDV'],['CRJ9','N162PQ','SKW']]){
  const aircraft={reg,call:op+'5154',id:tails[reg]?.id||'000001',type}
  const m=identity(aircraft,{...lib,tails})
  assert.equal(deltaOperator(m),op)
  const q=new URL(studioURL(m,reg,{painted:true},hd),'http://localhost').searchParams
  assert.equal(q.get('operator'),op)
  assert.equal(q.get('reg'),reg)
  assert.equal(deltaOperator({...m,approx:true}),'')
  assert.equal(deltaOperator({...m,verified:false,viaPartner:false}),'')
  assert.equal(deltaOperator({...m,brand:'UAL'}),'')
  assert.equal(deltaOperator({...m,operating:'UNKNOWN'}),'')
 }
})
test('held mouse follows the chosen horizontal and vertical directions, including each arrow key',()=>{
 for(const [x,y,key] of [[1,0,'Right'],[-1,0,'Left'],[0,-1,'Up'],[0,1,'Down']]){
  assert.deepEqual(orbitDelta(x,y),[x,y])
  assert.deepEqual(arrowDelta('Arrow'+key),[x,y])
 }
 assert.deepEqual(orbitDelta(-2,3,'touch'),[2,3])
})
test('scrolling to a detail never moves inside the airframe, reversing returns to center',()=>{
 const aim=new WheelAim()
 const p=new Vector3(-5.73,-2.36,-7.11)
 let hits=0
 const air={body:true,renderer:{domElement:{getBoundingClientRect:()=>({width:1000,height:500,left:0,top:0})}},pick:(u,v)=>{hits++;assert.equal(u,-.5);assert.equal(v,.5);return p.clone()}}
 const event={clientX:250,clientY:125}
 aim.adjust(air,1,2.4,event);aim.adjust(air,2.4,maxZoom,event)
 assert.equal(hits,1)
 assert.ok(aim.point.distanceTo(p)<.05)
 assert.ok(maxZoom>=32&&maxDetail>=96)
 const full=lens(1/maxZoom)
 assert.equal(full.radius,lens(.41).radius)
 assert.ok(Math.abs(full.power/full.radius-maxZoom)<1e-8)
 assert.equal(full.power*detailLimit(1/maxZoom),maxDetail)
 aim.adjust(air,maxZoom,1.05,event)
 assert.ok(aim.point.length()<1)
 aim.adjust(air,1.05,1,event)
 assert.equal(aim.point,null)
 aim.restore([0,2,4000],38)
 assert.equal(aim.point,null)
})
test('the A320 has two coaxial 36-blade fans, exterior glazing and all door and flap motions',async()=>{
 const root=(await new NodeIO().read('public/models/a320.glb')).getRoot()
 const nodes=root.listNodes(),mechanism=root.getExtras().mechanism
 const parts=nodes.filter(n=>n.getExtras().m&&n.getName().startsWith('A320 '))
 for(const [name,count] of [['Gear',7],['Flap',4],['Fairing',6]])assert.equal(parts.filter(n=>n.getExtras().part.startsWith(name)).length,count)
 for(const n of nodes)for(const m of n.getExtras().m||[])assert.ok(mechanism.motions[m],n.getName())
 for(const side of ['Port','Starboard']){
  const rotor=nodes.find(n=>n.getName()==='Rotor.'+side)
  const members=nodes.filter(n=>n.getName().startsWith('Rotor')&&n.getName().endsWith('.'+side))
  assert.ok(members.length>=7)
  for(const n of members)assert.deepEqual(n.getTranslation(),rotor.getTranslation())
  assert.ok(Math.abs(Math.abs(rotor.getTranslation()[0])-5.75)<.00001)
  // Count separated leading edges by the angular gaps between vertices
  // at the tips. Do not rely on an exported node's name or metadata.
  const positions=nodes.find(n=>n.getName()==='RotorEdge.'+side).getMesh().listPrimitives()[0].getAttribute('POSITION')
  const angles=[]
  for(let i=0;i<positions.getCount();i++){
   const [x,y]=positions.getElement(i,[])
   if(Math.hypot(x,y)>.86)angles.push(Math.atan2(y,x))
  }
  angles.sort((a,b)=>a-b)
  assert.equal(angles.filter((a,i)=>a-(angles[i-1]??(angles.at(-1)-Math.PI*2))>.08).length,36)
 }
 for(const name of ['Arm finish','Warning enamel','Diverter alloy','Rubber gasket','Flush screw','Laminated border','De-iced probe'])assert.ok(nodes.some(n=>n.getName()==='Forebody · 3DA.'+name),name)
})
test('each illustrated kit keeps its exact source type, paint, registration and configuration when opened from a flight',()=>{
 assert.ok(wraps.length>=58)
 assert.equal(new Set(wraps.map(v=>v.type+v.op)).size,wraps.length)
 for(const {type,op,id} of wraps){
  const m=findWrap(type,op,hd,lib)
  assert.equal(m.id,id)
  assert.equal(m.paint,op)
  if(m.detail)assert.equal(m.detail.type,type)
  assert.equal(m.verified,false)
  const url=studioURL(m,'PR-MYX',{painted:true,rig:{state:{gear:1}}},hd)
  const q=new URL(url,'http://localhost').searchParams
  assert.equal(q.get('reg'),'PR-MYX')
  assert.equal(q.get('gear'),'1')
  const {frame,variant}=fromParams(frames,q)
  assert.equal(frame.type,type)
  assert.equal(variant.op,op)
  assert.equal(variant.id,id)
 }
})
test('opening an unpainted flight in the library cannot apply donor markings',()=>{
 for(const type of ['B78X','E75L','E295','A35K','B77W','A320']){
  const m=identity({type,reg:'',call:''},lib)
  assert.equal(m.paint,null)
  const q=new URL(studioURL(m,'',{painted:false},hd),'http://localhost').searchParams
  assert.equal(q.get('reg'),'')
  assert.equal(q.get('base'),'1')
  assert.equal(fromParams(frames,q).frame.type,type)
 }
})
test('brand art can be traced to a checksummed original and every derived image is present',()=>{
 const {artwork}=JSON.parse(fs.readFileSync('public/marks/credits.json'))
 for(const [name,r] of Object.entries(artwork)){
  if(r.sha256){
   assert.match(r.sha256,/^[a-f0-9]{64}$/)
   assert.match(r.source,/^https:\/\/commons\.wikimedia\.org\//)
  }else{
   assert.equal(lib.sources[r.source],r.commit)
   assert.ok(fs.existsSync('public'+r.license))
  }
  for(const output of r.outputs)assert.equal(fs.readFileSync('public/marks/'+output).toString('ascii',8,12),'WEBP')
 }
})

test('source SVGs match the checksums shipped with the web artwork',{skip:!fs.existsSync('assets/materials/marks')&&'Optional original artwork not installed'},()=>{
 const {artwork}=JSON.parse(fs.readFileSync('public/marks/credits.json'))
 for(const [name,r] of Object.entries(artwork))if(r.sha256){
  const buffer=fs.readFileSync('assets/materials/marks/'+name+'.svg')
  assert.equal(createHash('sha256').update(buffer).digest('hex'),r.sha256)
 }
})

test('Shift-drag moves the chosen point by the same CSS pixels at every magnification and bank',()=>{
 for(const z of [1,6,32,96]){
  const pivot=new Group()
  pivot.rotation.set(.08,1.2,.23)
  const camera=new PerspectiveCamera(38,1.6,.1,2000)
  camera.position.set(13,9,38)
  camera.zoom=z
  camera.lookAt(0,0,0)
  camera.updateProjectionMatrix();camera.updateMatrixWorld()
  const air={camera,pivot,span:48}
  const moved=panAnchor(air,null,132,-72,800)
  const p=moved.applyQuaternion(pivot.quaternion).project(camera)
  assert.ok(Math.abs(p.x*640+132)<.0001)
  assert.ok(Math.abs(p.y*400+72)<.0001)
  assert.ok(panAnchor(air,null,1e9,1e9,800).length()<=48*.753)
 }
})
