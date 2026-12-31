import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {Group} from 'three'
import {fitUndercarriage} from '../src/landing-gear.js'
import index from '../src/landing-gear-index.json' with {type:'json'}
import profiles from '../tools/landing-gear-spec.json' with {type:'json'}

const ejets=['e170','e175','e190','e195']
const bytes=k=>readFileSync('public/mechanisms/gear/'+k+'.glb')
const gltf=b=>JSON.parse(b.subarray(20,20+b.readUInt32LE(12)))
const hash=b=>createHash('sha256').update(b).digest('hex')

test('each supplemental kit fits the exact GLB and contains only the intended exterior joints',()=>{
 const keys=Object.keys(index).sort()
 assert.deepEqual(keys,[...ejets,...Object.keys(profiles)].sort())
 assert.deepEqual(readdirSync('public/mechanisms/gear').filter(f=>f.endsWith('.glb')).sort(),keys.map(k=>k+'.glb'))
 for(const k of keys){
  const b=bytes(k),g=gltf(b)
  const src=readFileSync('public/models/'+k+'.glb'),skin=gltf(src)
  const spec=g.extras.landingGear
  assert.equal(hash(b).slice(0,12),index[k],k)
  assert.equal(spec.hash,hash(src),k)
  assert.equal(spec.key,k)
  assert.equal(spec.nodes,skin.nodes.length,k)
  assert.equal(skin.extras?.mechanism??skin.extras?.air3d,undefined,k)
  assert.ok(Number.isFinite(spec.floor)&&spec.track>0&&spec.wheelbase>0,k)
  const doors=new Set()
  for(const {node,primitive,count,edits} of spec.meshes){
   const f=skin.meshes[skin.nodes[node].mesh].primitives[primitive]
   assert.equal(skin.accessors[f.indices??f.attributes.POSITION].count,count*3,k)
   for(const [face,fragments]of edits){
    assert.ok(face>=0&&face<count,k)
    for(const [panel,...coords]of fragments){
     assert.ok(panel>=0&&panel<=spec.panels.length,k)
     if(panel)doors.add(panel)
     assert.ok(coords.length>=6&&coords.length%2===0,k)
     for(let i=0;i<coords.length;i+=2)assert.ok(coords[i]>=0&&coords[i+1]>=0&&coords[i]+coords[i+1]<=1e6,k)
    }
   }
  }
  assert.equal(doors.size,spec.panels.length,k)
  assert.ok(doors.size>=4,k)
  const strokes=new Set(g.nodes.map(n=>n.extras.stroke))
  assert.equal(strokes.size,spec.legs.length,k)
  for(const [i,leg]of spec.legs.entries()){
   assert.ok(strokes.has(i),k)
   assert.ok(leg.axle[1]>spec.floor,k)
   if(leg.parent!=null)assert.ok(leg.parent<i,k)
   for(const m of [leg,leg.fold].filter(Boolean)){
    assert.equal(m.ip.at(-1),0,k)
    assert.ok(m.ip[2]>=.165&&m.ip[4]<.85,k)
   }
  }
 }
})

test('the E-Jet fleet folds twin wheels into existing recesses with a level contact plane',()=>{
 for(const [i,k]of ejets.entries()){
  const {legs,panels,track,wheelbase,floor}=gltf(bytes(k)).extras.landingGear
  const [nose,left,right]=legs
  const close=(a,b)=>assert.ok(Math.abs(a-b)<.00001,k)
  assert.equal(legs.length,3)
  assert.equal(panels.length,6)
  assert.ok(legs.every(l=>l.wheels===2))
  assert.ok(left.exposed&&right.exposed&&left.fold&&right.fold&&!nose.exposed)
  close(nose.axle[1]-.3048,floor)
  close(left.axle[1]-(i<2?.4826:.5207),floor)
  close(right.axle[1],left.axle[1])
  close(right.axle[0]-left.axle[0],track)
  close((right.axle[0]+left.axle[0])/2,nose.axle[0])
  close(left.axle[2]-nose.axle[2],wheelbase)
  assert.equal(wheelbase,[10.62,11.4,13.83,14.63][i])
 }
})

test('an unrelated kit or topology mismatch leaves the original aircraft usable',()=>{
 const scene=new Group(),meta={airframe:'e170',motions:[]}
 const parser={json:gltf(readFileSync('public/models/e170.glb')),associations:new Map()}
 for(const k of ['e190','e170']){
  fitUndercarriage(scene,parser,meta,{parser:{json:gltf(bytes(k))}})
  assert.equal(scene.children.length,0)
  assert.equal(meta.gearFloor,undefined)
  assert.equal(meta.motions.length,0)
 }
})
