import {test} from 'node:test'
import assert from 'node:assert/strict'
import {CityRequests} from '../src/earth/municipal.js'

test('a canceled flight releases waiting requests for the municipal service',async()=>{
 const queue=new CityRequests(1)
 const a=new AbortController(),b=new AbortController()
 let finish
 const first=queue.run(a.signal,()=>new Promise(resolve=>{finish=resolve}))
 const second=queue.run(b.signal,()=>assert.fail('stale camera requested imagery'))
 b.abort()
 await assert.rejects(second,{name:'AbortError'})
 finish(5)
 assert.equal(await first,5)
 assert.equal(await queue.run(a.signal,async()=>6),6)
})

test('a city server cooldown also applies to already queued jobs and then expires',async()=>{
 let now=10_000
 const queue=new CityRequests(1,()=>now),signal=new AbortController().signal
 const first=queue.run(signal,async()=>{
  queue.defer(new Response('',{status:429,headers:{'retry-after':'125'}}))
  throw Error('service unavailable')
 })
 const second=queue.run(signal,()=>assert.fail('started during cooldown'))
 await assert.rejects(first,/unavailable/)
 await assert.rejects(second,/cooldown/)
 now+=124_999
 await assert.rejects(queue.run(signal,()=>assert.fail('retry too early')),/cooldown/)
 now+=1
 assert.equal(await queue.run(signal,async()=>13),13)
})

test('white survey margins become transparent but an isolated white roof stays opaque',async()=>{
 const {clearMargin}=await import('../src/earth/municipal.js')
 const n=48,pixels=new Uint8ClampedArray(n*n*4)
 const area=(x,y)=>4*(y*n+x)
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const margin=x<7||x<16&&y<14,roof=y>=22&&y<38&&x>14&&x<30
  const light=roof||margin||x===n-1&&y===7
  pixels.set(light?[254,255,253,255]:[79,83,95,255],area(x,y))
 }
 assert.equal(clearMargin(pixels,n),n*7+14*9)
 assert.equal(pixels[area(13,13)+3],0)
 assert.equal(pixels[area(27,31)+3],255)
 assert.equal(pixels[area(n-1,7)+3],255)
 // The JPEG edge can leave several rows of isolated bright pixels.
 assert.equal(pixels[area(9,14)+3],0)
 assert.ok(pixels[area(8,24)+3]<255)
 assert.equal(pixels[area(40,32)+3],255)
 assert.equal(clearMargin(pixels.fill(255),n),n*n)
 assert.equal(clearMargin(pixels.fill(122),n),0)
})
