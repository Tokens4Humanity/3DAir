import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {localFrame,project,viewInSpace} from '../src/earth/geodesy.js'
import {Coverage,resolveCoverage} from '../src/earth/coverage.js'
import {TileStore} from '../src/earth/tile-store.js'

function camera(lat,lon,height,bearing=0,pitch=25,fov=33){
 const c=new PerspectiveCamera(fov,16/9,.5,110000)
 const frame=localFrame({lat,lon},height)
 const angle=bearing*Math.PI/180
 c.lookAt(Math.sin(angle),-Math.tan(pitch*Math.PI/180),-Math.cos(angle))
 return {frame,view:viewInSpace(c,frame),height:720,ground:0}
}
const has=(list,lat,lon)=>list.some(({x,y,z})=>{
 const p=project(lat,lon,z)
 return Math.floor(p.x)===x&&Math.floor(p.y)===y
})

test('the visible cone selects the right side of a city and wraps at the date line',()=>{
 const coverage=new Coverage()
 const north=coverage.select(camera(40,-74,140))
 const south=coverage.select(camera(40,-74,140,180))
 assert.ok(has(north.leaves,40.003,-74))
 assert.ok(!has(north.leaves,39.85,-74))
 assert.ok(has(south.leaves,39.997,-74))
 assert.ok(!has(south.leaves,40.15,-74))
 const wrap=coverage.select(camera(0,179.999,750,90))
 assert.ok(has(wrap.leaves,0,-179.985))
 assert.ok(wrap.leaves.every(t=>t.x>=0&&t.x<2**t.z))
})

test('close zoom, cruise and high latitudes bound demand without gaps at screen sample points',()=>{
 const coverage=new Coverage()
 for(const [lat,lon,h,fov] of [[40,-74,150,2],[39,-106,9700,33],[78,20,2600,40],[-23,-46,1300,33]]){
  const args=camera(lat,lon,h,-37,34,fov)
  const plan=coverage.select(args)
  assert.ok(plan.leaves.length<260,plan.leaves.length+' leaves')
  for(const x of [-.94,0,.94])for(const y of [-.93,-.3,.55]){
   const p=new Vector3(x,y,.5).unproject(args.view.camera)
   p.multiplyScalar(-h/p.y)
   assert.ok(has(plan.leaves,lat-p.z/111195,lon+p.x/(111195*Math.cos(lat*Math.PI/180))))
  }
 }
})

test('replacing a parent waits for all visible children and preserves coverage after a turn',()=>{
 const a={},b={},base={},c={}
 const plan={roots:[{tile:base,children:[{tile:a},{tile:b,children:[{tile:c}]}]}]}
 const loaded=new Set([base,a])
 const visible=()=>resolveCoverage(plan,t=>loaded.has(t))
 assert.deepEqual(visible().selection,[base])
 assert.equal(visible().covered,true)
 loaded.add(b)
 assert.deepEqual(visible().selection,[a,b])
 loaded.add(c)
 assert.deepEqual(visible().selection,[a,c])
 loaded.delete(a);loaded.delete(base)
 assert.equal(visible().covered,false)
 assert.deepEqual(visible().selection,[c])
})

const turn=()=>new Promise(resolve=>setImmediate(resolve))
test('two cameras share one request and a hold can only draw resident tiles',async()=>{
 const loaded=[],disposed=[]
 const a={},b={},c={}
 const store=new TileStore({limit:1,load:async tile=>{
  loaded.push(tile)
  return {bytes:10,dispose:()=>disposed.push(tile)}
 }})
 store.request([a,b,a,c],false)
 await turn()
 assert.deepEqual(loaded,[a,b,c])
 assert.equal(store.bytes,30)
 store.request([a,b,{}],true)
 await turn()
 assert.equal(loaded.length,3)
 store.trim(20,new Set([a,b]))
 assert.deepEqual(disposed,[c])
 assert.equal(store.bytes,20)
 store.clear()
 assert.equal(disposed.length,3)
 assert.equal(store.bytes,0)
})
test('late responses are discarded after a camera change, even when a decoder cannot abort',async()=>{
 const pending=[],release=[]
 const store=new TileStore({limit:1,load:(tile,signal)=>new Promise(resolve=>pending.push({signal,finish:()=>resolve({bytes:50,dispose:()=>release.push(tile)})}))})
 const stale={},next={}
 store.request([stale],false)
 await turn()
 store.request([next],false)
 assert.ok(pending[0].signal.aborted)
 pending[0].finish()
 await turn()
 assert.deepEqual(release,[stale])
 assert.equal(store.bytes,0)
 pending[1].finish()
 await turn()
 assert.equal(store.get(next).bytes,50)
 store.clear()
})
test('a failed visible request does not spin and can recover on the next retry',async()=>{
 let tries=0
 const store=new TileStore({limit:1,load:async()=>{
  if(++tries===1)throw Error('offline')
  return {bytes:20,dispose(){}}
 }})
 const tile={}
 store.request([tile],false,0)
 await turn()
 store.request([tile],false,10)
 await turn()
 assert.equal(tries,1)
 assert.ok(!store.get(tile))
 store.request([tile],false,31000)
 await turn()
 assert.equal(tries,2)
 assert.equal(store.get(tile).bytes,20)
 store.clear()
})

test('a wide north-up view never requests terrain well outside the visible disk',()=>{
 const {view,frame}=camera(40.73,-74.05,24000,0,90,148)
 view.camera.aspect=1
 view.camera.updateProjectionMatrix()
 const disk=86000
 const plan=new Coverage().select({view:viewInSpace(view.camera,frame),height:896,ground:0,disk})
 assert.ok(has(plan.leaves,40.73,-74.05))
 for(const tile of plan.leaves){
  const p=tile.center.clone().applyMatrix4(frame.toLocal)
  assert.ok(Math.hypot(p.x,p.z)<=disk+.85*tile.width,tile.id)
 }
})
