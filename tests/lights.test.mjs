import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {a320Lights,logoPower,finProjection,exteriorLights,beamPower} from '../src/exterior-lights.js'
const read=file=>JSON.parse(fs.readFileSync(file))

test('all CRJ900 finishes use wing-root lights on the covers and a gear-mounted nose light only',()=>{
 const detail=read('public/data/detail.json')
 for(const name of Object.values(detail.types.CRJ9)){
  const g=read('public/fleet/'+detail.aircraft[name].path)
  const meta=g.extras.livesfo
  const lights=exteriorLights(meta)
  const landing=lights.filter(v=>v.k==='landing')
  assert.equal(landing.length,3,name)
  assert.deepEqual(lights.filter(v=>v.k!=='landing'),meta.lights.filter(v=>v.k!=='landing'))
  assert.equal(landing.filter(v=>v.gearOnly).length,1)
  assert.equal(landing.find(v=>v.gearOnly).side,'C')
  const wings=landing.filter(v=>!v.gearOnly)
  assert.deepEqual(wings.map(v=>v.p[0]).sort((a,b)=>a-b),[-1.81,1.81])
  for(const light of wings){
   assert.ok(light.diameter<.16)
   assert.equal(light.p[1],1.395)
   assert.ok(Math.abs(light.p[2]-15.996)<.02)
  }
 }
 assert.equal(exteriorLights({airframe:'a320',lights:a320Lights}),a320Lights)
 assert.equal(beamPower(1),1)
 assert.equal(beamPower(-1),0)
 assert.ok(beamPower(.5)<.12)
})

test('approach lighting follows extension and daylight on both sides of the tail',()=>{
 assert.equal(logoPower(1,1),0)
 assert.equal(logoPower(0,0),0)
 assert.equal(logoPower(0,1),1)
 assert.equal(logoPower(0,.2),.5)
 assert.equal(logoPower(.5,1),.25)
 for(const [k,count] of Object.entries({nav:3,beacon:2,landing:2,strobe:3})){
  assert.equal(a320Lights.filter(v=>v.k===k).length,count)
 }
 const [port,starboard]=a320Lights.filter(v=>v.k==='nav')
 assert.ok(port.p[0]<0&&port.col[0]>port.col[1])
 assert.ok(starboard.p[0]>0&&starboard.col[1]>starboard.col[0])
})
test('A320 family lamp projections reach coated fin geometry in every supported variant',()=>{
 const detail=read('public/data/detail.json')
 for(const [name,file] of Object.entries(detail.aircraft)){
  const g=read('public/fleet/'+file.path)
  const fit=finProjection(g.extras.livesfo)
  if(!['a319','a320','a20n','a321','a21n'].includes(file.af)){assert.equal(fit,null);continue}
  const [offsetY,offsetZ,scale]=fit
  const fin=g.meshes.some(mesh=>mesh.primitives.some(p=>{
   const material=g.materials[p.material]
   const max=g.accessors[p.attributes.POSITION].max
   return material.extras?.coating&&Math.abs(max[1]*scale+offsetY)<.52&&Math.abs(max[2]*scale+offsetZ)<4
  }))
  assert.ok(fin,name)
 }
})
