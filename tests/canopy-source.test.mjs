import {test} from 'node:test'
import assert from 'node:assert/strict'
import site from '../cloudflare/site.mjs'
import {trafficPlugin} from '../server/traffic.mjs'
import {canopyCell,canopyIndex} from '../server/canopy.mjs'

// A public CHMv2 block is one z14 XYZ cell. The fixture uses made-up
// offsets and values, including a mask IFD before the height overview.
function directory(){
 const a=Buffer.alloc(98304)
 a.write('II');a.writeUInt16LE(42,2);a.writeUInt32LE(32,4)
 const ifd=(start,next,bits)=>{
  const tags=[[256,8192],[257,8192],[258,bits],[259,8],[262,1],[277,1],[317,1],
   [322,512],[323,512],[324,3000],[325,5000]]
  a.writeUInt16LE(tags.length,start)
  for(const [j,[key,value]] of tags.entries()){
   const i=start+2+j*12
   a.writeUInt16LE(key,i);a.writeUInt16LE(key>=324?4:3,i+2)
   a.writeUInt32LE(key>=324?256:1,i+4)
   a.writeUInt32LE(value,i+8)
  }
  a.writeUInt32LE(next,start+2+tags.length*12)
 }
 ifd(32,200,1)
 ifd(200,0,8)
 for(let i=0;i<256;i++){
  a.writeUInt32LE(120000+i*100,3000+4*i)
  a.writeUInt32LE(59,5000+4*i)
 }
 return a
}
test('a visible canopy cell reads only its TIFF directory and exact row-major block',async()=>{
 const ranges=[]
 const read=async(url,options)=>{
  const range=options.headers.range
  assert.ok(url.endsWith('/0320101101.tif'))
  assert.equal(options.redirect,'error')
  assert.deepEqual(Object.keys(options.headers),['range'])
  ranges.push(range)
  return new Response(range.startsWith('bytes=0-')?directory():new Uint8Array(59),{status:206})
 }
 const x=301*16+3,y=384*16+7
 const output=await canopyCell(x,y,{read})
 assert.equal(output.byteLength,59)
 assert.deepEqual(ranges,['bytes=0-98303','bytes=131500-131558'])
})
test('disconnecting the Worker request cancels its outstanding directory read',async t=>{
 const caller=new AbortController()
 const waiting=Promise.withResolvers()
 let upstream
 t.mock.method(globalThis,'fetch',(_,options)=>{
  assert.equal(options.headers.range,'bytes=0-98303')
  upstream=options.signal
  return waiting.promise
 })
 const response=site.fetch(new Request('https://example.org/api/canopy?x=600&y=80',{signal:caller.signal}),{})
 caller.abort()
 waiting.reject(new Error('Closed connection'))
 await response
 assert.equal(upstream.aborted,true)
})

test('one local disconnect leaves a shared directory for the other cell',async t=>{
 const caller=new AbortController(),ranges=[]
 const waiting=Promise.withResolvers()
 let upstream
 t.mock.method(globalThis,'fetch',(_,options)=>{
  ranges.push(options.headers.range)
  if(options.headers.range.startsWith('bytes=0-')){
   upstream=options.signal
   return waiting.promise
  }
  return new Response(new Uint8Array(59),{status:206})
 })
 const first=canopyCell(640,80,{signal:caller.signal})
 const second=canopyCell(641,80)
 caller.abort()
 assert.equal(upstream.aborted,false)
 waiting.resolve(new Response(directory(),{status:206}))
 await assert.rejects(first,{name:'AbortError'})
 assert.equal((await second).length,59)
 assert.deepEqual(ranges,['bytes=0-98303','bytes=120100-120158'])
})

test('an unknown layout, a malformed offset and an oversized block all fail closed',async()=>{
 const wrong=directory()
 wrong.writeUInt16LE(43,2)
 assert.throws(()=>canopyIndex(wrong))
 const missing=directory()
 missing.writeUInt32LE(0,4)
 assert.throws(()=>canopyIndex(missing))
 const broken=directory()
 broken.writeUInt32LE(9999999,5000)
 let calls=0
 const read=async()=>{calls++;return new Response(broken,{status:206})}
 await assert.rejects(canopyCell(0,0,{read}))
 assert.equal(calls,1)
 await assert.rejects(canopyCell(19000,3,{read}))
 assert.equal(calls,1)
})
test('a missing scene is optional, a full archive is never consumed',async()=>{
 assert.equal(await canopyCell(2,1,{read:async()=>new Response(null,{status:404})}),null)
 let canceled=false
 const read=async()=>({status:200,body:{cancel:()=>{canceled=true}}})
 await assert.rejects(canopyCell(0,5,{read}))
 assert.ok(canceled)
})
test('Worker validates the cell and origin before access, without forwarding traffic credentials',async t=>{
 const get=(query,init)=>site.fetch(new Request('https://example.org/api/canopy?'+query,init),{ADSB_LOL_KEY:'private-flight-test'})
 let calls=0
 t.mock.method(globalThis,'fetch',async(url,options)=>{
  calls++
  assert.equal(new URL(url).hostname,'dataforgood-fb-data.s3.us-east-1.amazonaws.com')
  assert.deepEqual(Object.keys(options.headers),['range'])
  return new Response(null,{status:404})
 })
 for(const query of ['x=0','x=16384&y=0','x=-1&y=5','x=1&y=3.5']){
  assert.equal((await get(query)).status,400)
 }
 assert.equal((await get('x=7&y=8',{headers:{origin:'https://elsewhere.test'}})).status,403)
 assert.equal(calls,0)
 const r=await get('x=7&y=8')
 assert.equal(r.status,204)
 assert.match(r.headers.get('cache-control'),/no-store/)
 assert.equal(calls,1)
})

// Give each adapter a different TIFF so a previous directory cannot mask a miss.
for(const [mode,x] of [['Worker',100],['configureServer',116],['configurePreviewServer',132]]){
 test(mode+' permits private reuse of canopy heights and retries an empty cell',async t=>{
  let get,handler
  if(mode==='Worker')get=url=>site.fetch(new Request('https://example.org/api'+url),{})
  else{
   trafficPlugin({MODEL_REQUESTS_DB:':memory:'})[mode]({middlewares:{use:(_,h)=>handler=h},httpServer:{once:(_,fn)=>t.after(fn)}})
   get=async url=>{
    const headers=new Headers()
    const res={setHeader:(k,v)=>headers.set(k,v),once(){},end(bytes){this.data=bytes}}
    await handler({method:'GET',url,headers:{}},res)
    return new Response(res.data,{status:res.statusCode,headers})
   }
  }
  let missing=true
  t.mock.method(globalThis,'fetch',async(_,options)=>{
   if(missing)return new Response(null,{status:404})
   const index=options.headers.range.startsWith('bytes=0-')
   return new Response(index?directory():new Uint8Array(59),{status:206})
  })
  const load=()=>get('/canopy?x='+x+'&y=300')
  const empty=await load()
  assert.equal(empty.status,204)
  assert.match(empty.headers.get('cache-control'),/no-store/)
  missing=false
  const full=await get('/canopy?x='+x+'&y=400')
  assert.equal(full.status,200)
  assert.equal((await full.arrayBuffer()).byteLength,59)
  assert.equal(full.headers.get('cache-control'),'private, max-age=86400')
  assert.equal((await load()).status,200)
 })
}
