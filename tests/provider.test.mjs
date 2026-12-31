import test from 'node:test'
import assert from 'node:assert/strict'
import {trafficPlugin} from '../server/traffic.mjs'
import worker from '../cloudflare/traffic.mjs'

const origin='https://3dair.org'
const route='/traffic?lat=40&lon=-74&r=24'
const secret='example-test-key'
for(const mode of ['configureServer','configurePreviewServer','Worker']){
 for(const [name,value] of [['no key',undefined],['blank','  '],['key present',' '+secret+' ']]){
  test(mode+' chooses its own ADS-B credentials with '+name,async t=>{
   const env={MODEL_REQUESTS_DB:':memory:',ADSB_LOL_PLAN:'clearance',ADSB_LOL_KEY:value,GOOGLE_MAPS_API_KEY:'browser-token'}
   const keyed=!!value?.trim()
   const sent=[]
   t.mock.method(globalThis,'fetch',async(url,options)=>{
    sent.push({url:new URL(url),...options})
    return Response.json({now:Date.now(),ac:[]})
   })
   const headers={'x-api-key':'client-supplied','authorization':'ignored'}
   let call
   if(mode==='Worker'){
    call=async url=>{
     const response=await worker.fetch(new Request(origin+'/api'+url,{headers}),env)
     assert.equal(response.status,200)
     return response.json()
    }
   }else{
    let handler
    trafficPlugin(env)[mode]({middlewares:{use:(prefix,h)=>handler=h},httpServer:{once:(event,fn)=>t.after(fn)}})
    call=async url=>{
     const res={setHeader(){},end(s){this.result=JSON.parse(s)}}
     await handler({method:'GET',url,headers},res)
     assert.equal(res.statusCode,200)
     return res.result
    }
   }
   assert.deepEqual(await call('/config'),{googleKey:'browser-token',refresh:keyed?8000:20000})
   const result=await call(route+'&ADSB_LOL_KEY=fromquery')
   assert.equal(result.dailyLimit,keyed?6000:500)
   assert.ok(!JSON.stringify(result).includes(secret))
   await call('/details?q=A4000F')
   assert.equal(sent.length,2)
   assert.equal(sent[0].url.hostname,'api.adsb.lol')
   assert.equal(sent[0].headers['x-api-key'],keyed?secret:undefined)
   assert.equal(sent[1].url.hostname,'api.adsbdb.com')
   assert.equal(sent[1].headers['x-api-key'],undefined)
   for(const request of sent){
    assert.equal(request.headers.authorization,undefined)
    assert.equal(request.redirect,mode==='Worker'?'manual':'error')
    assert.ok(!request.url.href.includes(secret))
    assert.ok(!request.url.href.includes('fromquery'))
   }
  })
 }
}
test('Worker rejects other paths, cross-origin requests, unsupported methods and accidental secret reuse',async()=>{
 const env={ADSB_LOL_KEY:secret,GOOGLE_MAPS_API_KEY:secret}
 const request=(path,init)=>worker.fetch(new Request(origin+'/api'+path,init),env)
 assert.equal((await request('/anything')).status,404)
 assert.equal((await request(route,{method:'POST'})).status,405)
 assert.equal((await request(route,{headers:{origin:'https://example.org'}})).status,403)
 assert.equal((await request(route,{headers:{'sec-fetch-site':'cross-site'}})).status,403)
 assert.deepEqual(await (await request('/config')).json(),{googleKey:'',refresh:8000})
})

for(const mode of ['configureServer','configurePreviewServer']){
 test(mode+' starts offline without requesting a shared browser credential',async t=>{
  let requests=0,handler
  t.mock.method(globalThis,'fetch',async()=>{requests++;throw Error('No configuration service')})
  trafficPlugin({MODEL_REQUESTS_DB:':memory:'})[mode]({middlewares:{use:(_,h)=>handler=h},httpServer:{once:(_,fn)=>t.after(fn)}})
  const res={setHeader(){},end(s){this.result=JSON.parse(s)}}
  await handler({method:'GET',url:'/config',headers:{host:'localhost:5183'}},res)
  assert.deepEqual(res.result,{googleKey:'',refresh:20000})
  assert.equal(requests,0)
 })
}
