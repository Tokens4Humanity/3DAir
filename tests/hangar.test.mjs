import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {hangarIndex,lookup,fromParams} from '../src/hangar-index.js'
import {identity} from '../src/catalog.js'
import {cameraFit} from '../src/fit.js'
const read=k=>JSON.parse(fs.readFileSync('public/data/'+k+'.json'))
const lib=read('catalog'),hd=read('detail'),names=read('kit-names')
lib.detail=hd
const frames=hangarIndex(lib,hd,names)
const index=frames.flatMap(f=>f.variants)
test('every mesh and paint in the index has an unambiguous link and is reachable',()=>{
 const keys=new Set(index.map(v=>v.id))
 assert.equal(keys.size,index.length)
 for(const [key,model] of Object.entries(lib.aircraft)){
  assert.ok(keys.has(key),key)
  for(const op of Object.keys({...model.profiles,...lib.paint[key]}))assert.ok(keys.has(key+'/'+op),key+'/'+op)
 }
 for(const key of Object.keys(hd.aircraft))assert.ok(keys.has(key),key)
 for(const v of index){
  const found=fromParams(frames,new URLSearchParams({model:v.id}))
  assert.equal(found.variant,v)
  assert.equal(found.frame.type,v.type)
  assert.ok(v.label&&v.type&&v.key)
 }
})
test('library search combines airframe and operator, including variations in punctuation',()=>{
 for(const term of ['delta A320-200','DAL Airbus 320','320 Delta Air Lines'])assert.equal(lookup(frames,term)[0].match.id,'a320/DAL')
 assert.equal(lookup(frames,'A21N')[0].frame.name,'Airbus A321neo')
 assert.equal(lookup(frames,'B77W United')[0].match.id,'b77w-united')
 assert.equal(lookup(frames,'1900d')[0].frame.type,'B190')
 assert.equal(lookup(frames,'A320 Mars Aviation').length,0)
 assert.equal(fromParams(frames,new URLSearchParams()).variant.id,'a320/DAL')
})
test('archive entries cannot leak into operational matching and affiliates stay type-specific',()=>{
 for(const [type,op,brand] of [['A21N','WUK','WZZ'],['A20N','WMT','WZZ'],['A319','EJU','EZY'],['A320','EZS','EZY'],['B738','RUK','RYR']]){
  const m=identity({type,call:op+'113'},lib)
  assert.equal(m.paint,brand);assert.equal(m.op,op);assert.ok(m.viaPartner)
 }
 for(const [type,op] of [['A320','AAN'],['B738','AMS'],['B77W','TAM'],['B789','EJU'],['B738','WMT']]){
  const m=identity({type,call:op+'113'},lib)
  assert.equal(m.paint,null,type+op)
 }
})
test('operational Malaysia aircraft use the illustrated current scheme, not the archived 40 year special',()=>{
 const match=identity({type:'B738',call:'MAS123'},lib)
 assert.equal(match.wrap,'malaysia')
 assert.equal(match.source,'b738-delta')
 assert.equal(match.finish,'Illustrated paint')
 assert.equal(match.verified,false)
 assert.ok(index.find(v=>v.id==='b738/MAS').displayOnly)
})
test('camera fit handles edge cases including nearly vertical cameras',()=>{
 const data=new Float32Array([0,-.05,-.5,.1,.4,.5,-.4,0,.2,.4,0,.2])
 for(const a of [-Math.PI,0,Math.PI/2])for(const e of [0,Math.PI/2,-Math.PI/2])for(const asp of [.44,1,1.77,3.8]){
  const {half,x,y}=cameraFit(data,a,e,1.6,asp,.76,.62)
  assert.ok(half>.1&&half<2&&Math.abs(x)<.5&&Math.abs(y)<.5)
 }
})
