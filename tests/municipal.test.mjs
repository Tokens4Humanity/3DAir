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
