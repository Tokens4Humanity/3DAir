import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {isPhone} from '../src/device.js'
import {flightParams,readView} from '../src/view.js'
import {mapStudioURL} from '../src/library-link.js'
import {resolveModel} from '../src/model-options.js'

test('phone flight mode follows the device through rotation and desktop-sized viewports',()=>{
 for(const userAgent of [
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148',
  'Mozilla/5.0 (Linux; Android 15; Pixel 7) AppleWebKit/537.36 Chrome/145.0 Mobile Safari/537.36',
  'Mozilla/5.0 (Android 15; Mobile; rv:145.0) Gecko/145.0 Firefox/145.0',
  'Mozilla/5.0 (iPod touch; CPU iPhone OS 15_0 like Mac OS X) Mobile',
 ]){
  assert.ok(isPhone({userAgent,platform:'MacIntel',width:920,height:420}))
 }
 assert.ok(isPhone({userAgentData:{mobile:true}}))
 assert.ok(isPhone({userAgent:'Mozilla/5.0 (Linux; Android 10; K)',userAgentData:{mobile:true}}))
})

test('tablets, iPad desktop browsing, touch laptops and narrow windows keep Air mode',()=>{
 for(const userAgent of [
  'Mozilla/5.0 (iPad; CPU OS 16_3 like Mac OS X) Mobile/15E148 Safari/604.1',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) Mobile/15E148 Safari/605.1.15',
  'Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 Chrome/140.0 Safari/537.36',
  'Mozilla/5.0 (Android 12; Tablet; rv:110) Gecko/110 Firefox/110.0',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64; Touch) AppleWebKit/537.36',
  '',
 ])assert.equal(isPhone({userAgent,width:355,height:700,maxTouchPoints:8}),false,userAgent)
})

test('overhead links keep the flight or replay time and pause without camera parameters',()=>{
 const f={id:'AC159A',call:'RPA5753'}
 const a={track:{current:f}}
 assert.equal(flightParams(a).toString(),'flight=AC159A')
 const q=flightParams({...a,replay:[f],ms:132432,paused:true})
 assert.equal(q.toString(),'replay=RPA5753&t=132.4&pause=1')
 assert.ok(readView(q).paused)
 assert.equal(flightParams({...a,replay:[f],ms:0}).toString(),'replay=RPA5753&t=0')
})

test('the phone Lab link keeps the selected exterior and registration without loading a model',()=>{
 const read=k=>JSON.parse(readFileSync('public/data/'+k+'.json','utf8'))
 const library={...read('catalog'),detail:read('detail'),tails:read('tails')}
 for(const [recording,key] of [['rpa5753','e170/DAL'],['dal2702','a21n-delta']]){
  const f=read(recording).points[0]
  const id=resolveModel(f,library)
  const q=new URL(mapStudioURL(id,f.reg,library.detail),'https://3dair.org').searchParams
  assert.equal(q.get('model'),key)
  assert.equal(q.get('reg'),f.reg)
  if(recording==='rpa5753')assert.equal(q.get('operator'),'RPA')
 }
 assert.equal(mapStudioURL({key:null},'N123',library.detail),'/fleet.html')
 const house=mapStudioURL({key:'b764',type:'B764',approx:true},'N123',library.detail)
 assert.match(house,/model=b764-3dair/)
 assert.doesNotMatch(house,/N123/)
})
