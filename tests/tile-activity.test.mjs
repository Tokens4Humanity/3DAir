import test from 'node:test'
import assert from 'node:assert/strict'
import {GlobePass,TileActivity,TileTraffic,drawFromMemory} from '../src/tile-activity.js'

test('the globe-only layer processes real tile jobs without a main-camera traversal',()=>{
 const calls=[],layer={update(){calls.push('main')},updateForPass(){calls.push('hidden')},
  prePassesUpdate(frame){calls.push('before'+frame.id)},postPassesUpdate(frame){calls.push('after'+frame.id)}}
 const pass=new GlobePass(layer)
 const frame={id:7}
 pass.prePassesUpdate(frame);pass.update(frame);pass.updateForPass?.(frame);pass.postPassesUpdate(frame)
 assert.deepEqual(calls,['before7','after7'])
 assert.equal(pass.isDestroyed(),false)
 pass.destroy()
 assert.equal(pass.isDestroyed(),true)
 assert.equal(layer.update instanceof Function,true)
})
test('holding the first view always restores the server cap even on a render error',()=>{
 const key='tile.googleapis.com:443',servers={other:4,[key]:44}
 const scheduler={requestsByServer:servers}
 const widget={render(){
  assert.deepEqual(servers,{other:4,[key]:0})
  throw Error('failed frame')
 }}
 assert.throws(()=>drawFromMemory(scheduler,widget),/failed frame/)
 assert.deepEqual(servers,{other:4,[key]:44})
 delete servers[key]
 drawFromMemory(scheduler,{render(){assert.equal(servers[key],0)}})
 assert.deepEqual(servers,{other:4})
})
const tile=(x=0,h=0)=>({boundingSphere:{center:{x,y:0,z:h}}})
const camera={positionWC:{x:0,y:0,z:165},directionWC:{x:0,y:0,z:-1}}
test('the globe test separates initially loaded parents, exact visible matches and finer children',()=>{
 const a=new TileActivity(true)
 const [parent,body,unseen,far,fine]=[tile(1),tile(30,850),tile(42),tile(50.01),tile(7)]
 a.begin(true)
 for(const t of [parent,body,unseen,far])a.loaded(t)
 for(const t of [parent,body,body,far])a.visible(t,true,1)
 a.end(1)
 assert.equal(a.read().globe,3)
 assert.equal(a.read().only,3)
 assert.equal(a.read().mainBefore,0)
 a.reveal(camera,50,true)
 a.begin(true)
 for(const t of [parent,body,unseen,far])a.visible(t,false)
 a.end(1)
 assert.equal(a.read().prepared,4)
 assert.equal(a.read().drawn,3)
 assert.equal(a.read().first,4)
 assert.equal(a.read().nearDrawn,2)
 assert.equal(a.read().near,3)
 fine.parent=parent
 a.resume()
 a.loaded(fine)
 a.begin(true)
 for(const t of [body,far,fine])a.visible(t,true,2)
 for(const t of [fine,body,body,far])a.visible(t,false)
 a.end(2)
 assert.equal(a.read().prepared,2)
 assert.equal(a.read().drawn,2)
 assert.equal(a.read().immediate,2)
 assert.equal(a.read().near,2)
 assert.equal(a.read().nearDrawn,1)
 assert.equal(a.read().nearReady,1)
 assert.equal(a.read().coarse,1)
 assert.equal(a.read().main,3)
 // Reloading the same tile cannot turn it back into a warm match.
 a.unload(body);a.loaded(body)
 a.begin(false);a.visible(body,false);a.end(2)
 assert.equal(a.read().drawn+a.read().prepared+a.read().immediate+a.read().globe,0)
})
test('turn, return and a hidden globe count exact retained instances separately from reloaded tiles',()=>{
 const [home,evicted,both,globe,late]=[tile(),tile(),tile(),tile(),tile()]
 const a=new TileActivity()
 a.begin(true)
 for(const t of [both,globe])a.visible(t,true,1)
 for(const t of [home,both,evicted])a.visible(t,false)
 a.end(1)
 assert.equal(a.read().only,1)
 a.turn()
 a.begin(true)
 a.visible(late,true,2)
 for(const t of [globe,both,late])a.visible(t,false)
 a.end(2)
 assert.equal(a.read().fromGlobe,1)
 assert.equal(a.read().globe,1)
 a.unload(evicted)
 assert.equal(a.read().kept,2)
 a.back()
 a.begin(false)
 for(const t of [home,evicted,evicted,late])a.visible(t,false)
 a.end(2)
 const r=a.read()
 assert.equal(r.original,3)
 assert.equal(r.reused,1)
 assert.equal(r.again,1)
 assert.equal(r.globe,0)
 assert.equal(r.kept,2)
})
test('a same-object reload during the turn cannot be credited to the globe',()=>{
 const a=new TileActivity(),v=tile()
 a.begin(true);a.visible(v,true,1);a.end(1)
 a.turn();a.unload(v);a.loaded(v)
 a.begin(true);a.visible(v,false);a.end(2)
 assert.equal(a.read().fromGlobe,0)
 assert.equal(a.read().globe,0)
})
test('browser traffic excludes old, foreign, and unavailable timing data',()=>{
 const t=new TileTraffic()
 t.dispose()
 t.observer={}
 const sample={name:'https://tile.googleapis.com/3d',startTime:t.since+1,transferSize:1210000}
 t.count([{...sample,startTime:t.since-10},{...sample,name:'https://tile.googleapis.com.example/3d'}])
 assert.equal(t.label,'—')
 t.count([sample])
 assert.equal(t.label,'1.2 MB')
 t.reset()
 t.count([{...sample,startTime:t.since+1,transferSize:0,encodedBodySize:1209700}])
 assert.equal(t.label,'0 B')
 t.count([{...sample,startTime:t.since+1,transferSize:0}])
 assert.equal(t.label,'—')
 t.count([{...sample,startTime:t.since+1}])
 assert.equal(t.label,'1.2 MB+')
 t.reset()
 t.count([{...sample,startTime:t.since+1,transferSize:9301}])
 assert.equal(t.label,'10 kB')
})
