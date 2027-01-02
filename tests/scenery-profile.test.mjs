import test from 'node:test'
import assert from 'node:assert/strict'
import {networkBySource,splitTime} from '../tools/scenery-profile.mjs'

test('parallel reads and building work share the same second only once',()=>{
 const spans=[
  ['network',-50,600],['network',400,800],['buildings',300,450],
  ['terrain',700,850],['draw',300,900],['upload',760,840],
  ['queue',0,930],['shader',990,1100]
 ]
 const {active,wall}=splitTime(spans,0,1000)
 assert.equal(active.network,800)
 assert.equal(active.upload,80)
 assert.equal(active.queue,930)
 assert.equal(wall.network,550)
 assert.equal(wall.overlap,250)
 assert.equal(wall.compute,50)
 assert.equal(wall.main,60)
 assert.equal(wall.queue,30)
 assert.equal(wall.other,60)
 assert.equal(Object.values(wall).reduce((a,b)=>a+b),1000)
})

test('crop spans to the measured phase, including simultaneous endpoints',()=>{
 const rows=[['decode',0,20],['decode',20,35],['delivery',30,60],['queue',80,90]]
 const {active,wall}=splitTime(rows,10,50)
 assert.equal(active.decode,25)
 assert.equal(active.delivery,20)
 assert.equal(active.queue??0,0)
 assert.equal(wall.delivery,15)
 assert.equal(wall.compute,25)
 assert.equal(splitTime([],0,15).wall.other,15)
})

test('time by source counts parallel archive reads once and clips them to the measurement window',()=>{
 const spans=[
  ['network',-20,90,'buildings'],['network',50,250,'buildings'],
  ['network',200,320,'imagery'],['buildings',175,300],['queue',0,300,'city'],
  ['network',350,450,'canopy']
 ]
 assert.deepEqual(networkBySource(spans,0,300),{buildings:250,imagery:100})
 assert.equal(splitTime(spans,0,300).active.network,300)
 assert.deepEqual(networkBySource(spans,500,700),{})
})
