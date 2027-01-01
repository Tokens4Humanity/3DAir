import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {displayScale,engines,readDisplay,saveDisplay} from '../src/flight-display.js'
import {encodeView,readView,flightParams} from '../src/view.js'
import {groups} from '../src/evaluation-routes.js'

const params=text=>new URLSearchParams(text)
const defaults={engine:'cesium',resolution:'1080p',mode:'photo'}
test('the first flight uses Cesium and Full HD even when storage is disabled',()=>{
 const denied={getItem(){throw Error()},setItem(){throw Error()}}
 assert.deepEqual(readDisplay(params(''),denied),defaults)
 assert.deepEqual(readDisplay(params('engine=bad&resolution=8k&terrain=debug'),{getItem:()=>'<invalid>'}),defaults)
 assert.doesNotThrow(()=>saveDisplay('engine','open',denied))
})
test('Open Scenery ignores old Google settings and photographic links',()=>{
 const getItem=k=>({'3dair.engine':'open','3dair.openGoogle':'1','3dair.resolution':'4k'})[k]
 const read=q=>readDisplay(params(q),{getItem})
 assert.deepEqual(read(''),{engine:'open',mode:'terrain',resolution:'4k'})
 assert.deepEqual(read('engine=open&resolution=1080p'),{engine:'open',mode:'terrain',resolution:'1080p'})
 assert.equal(read('engine=open&terrain=photo').mode,'terrain')
 assert.equal(read('terrain=photo').mode,'terrain')
 assert.equal(readView(params('engine=open')).scenery,'terrain')
 assert.equal(readView(params('engine=open&terrain=photo')).scenery,'terrain')
 assert.equal(read('engine=cesium').mode,'photo')
 assert.equal(read('terrain=terrain').engine,'cesium')
 assert.equal(read('terrain=terrain').mode,'terrain')
 const set={}
 saveDisplay('resolution','4k',{setItem:(k,v)=>set[k]=v})
 assert.deepEqual(set,{'3dair.resolution':'4k'})
})
test('full frame resolution respects the chosen bounds and original aspect ratio',()=>{
 for(const [name,width,height] of [['1080p',1920,1080],['4k',3840,2160]]){
  for(const [w,h] of [[1280,720],[720,1280],[1536,864],[1920,1080],[3840,2160],[7680,4320],[820,1180],[3440,1440],[1512,982]]){
   const ratio=displayScale(w,h,name)
   const x=ratio*Math.max(w,h),y=ratio*Math.min(w,h)
   assert.ok(x<=width+.0001&&y<=height+.0001)
   assert.ok(Math.abs(width-x)<.0001||Math.abs(height-y)<.0001)
   if(Math.max(w,h)*9===Math.min(w,h)*16)assert.deepEqual([x,y].map(Math.round),[width,height])
  }
 }
 assert.equal(displayScale(0,0,'4k'),1)
})
test('sharing preserves engine, surface, pixels and camera without adding 3D options to phone URLs',()=>{
 const a={track:{current:{id:'ABCDEF'}},replay:[{call:'RPA5753'}],paused:true,ms:132000}
 const w={atmo:{lighting:'day',enabled:true},aircraft:{},target:{a:-40,e:21,z:1.75}}
 for(const engine of ['open','cesium'])for(const resolution of ['4k','1080p'])for(const mode of ['terrain','photo']){
  const q=encodeView(a,{...w,engine,resolution,mode})
  const d=readDisplay(q,{getItem:()=>null})
  const expected=engine==='open'?'terrain':mode
  assert.deepEqual([d.engine,d.resolution,d.mode],[engine,resolution,expected])
  assert.deepEqual(readView(q).cam,w.target)
  assert.equal(readView(q).scenery,expected)
  assert.equal(q.get('t'),'132')
  assert.equal(q.get('pause'),'1')
 }
 assert.equal(flightParams(a).toString(),'replay=RPA5753&t=132&pause=1')
})
test('all four comparison links show the same instant, camera and sunlight',()=>{
 const comparisons=groups.find(g=>g.id==='display').rows
 assert.deepEqual(comparisons.map(row=>row[0]),engines.map(([,label])=>label))
 const queries=comparisons.flatMap(([, ,...links])=>links.map(([,link])=>new URL(link,'http://localhost').searchParams))
 const settings=queries.map(q=>readDisplay(q,{getItem:()=>null}))
 assert.deepEqual(settings.map(({engine,mode,resolution})=>[engine,mode,resolution]),[
  ['cesium','photo','1080p'],['cesium','photo','4k'],['open','terrain','1080p'],['open','terrain','4k']
 ])
 for(const saved of ['0','1']){
  const storage={getItem:k=>({'3dair.engine':'open','3dair.resolution':'4k','3dair.openGoogle':saved})[k]}
  queries.forEach((q,i)=>{
   const {engine,mode,resolution}=readDisplay(q,storage)
   assert.deepEqual([engine,mode,resolution],[settings[i].engine,settings[i].mode,settings[i].resolution])
  })
 }
 const poses=queries.map(q=>{
  for(const key of ['engine','terrain','resolution'])q.delete(key)
  return q.toString()
 })
 assert.equal(new Set(poses).size,1)
 assert.equal(queries[0].get('pause'),'1')
 assert.equal(queries[0].get('weather'),'off')
})
test('the Cesium ground comparison changes only the surface with Open Scenery saved',()=>{
 const [,,...links]=groups.find(g=>g.id==='layers').rows.find(([title])=>title==='Manhattan ground')
 const storage={getItem:k=>({'3dair.engine':'open','3dair.resolution':'4k','3dair.openGoogle':'0'})[k]}
 const settings=links.map(([,link])=>{
  const {engine,mode,resolution}=readDisplay(new URL(link,'http://localhost').searchParams,storage)
  return [engine,mode,resolution]
 })
 assert.deepEqual(settings,[['cesium','photo','4k'],['cesium','terrain','4k']])
})
test('the homepage and Layers have searchable controls and no native dropdowns',()=>{
 const html=readFileSync('index.html','utf8')
 assert.doesNotMatch(html,/<select\b/i)
 assert.doesNotMatch(html,/openGoogle/)
 assert.deepEqual(engines,[['cesium','Cesium ion (Full)'],['open','Open Scenery (Optimized)']])
 for(const id of ['engine','resolution','flightEngine','flightResolution','lighting','scenery','edges']){
  assert.equal(html.split('id="'+id+'"').length,2)
 }
})
