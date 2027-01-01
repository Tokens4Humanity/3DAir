import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Scene,Vector3} from 'three'
import {localFrame,viewInSpace,ecef} from '../src/earth/geodesy.js'
import {crossings,replacesTower} from '../src/earth/crossings.js'
import {bridgeFrame,makeBridge,Bridges} from '../src/earth/bridges.js'

test('the measured towers match NYC DOT main spans and share the sea datum',()=>{
 const spans={Brooklyn:1595.5,Manhattan:1470,Williamsburg:1600}
 for(const c of crossings){
  const {span,transform}=bridgeFrame(c)
  assert.ok(Math.abs(span-spans[c.name]*.3048)<3,c.name)
  const west=new Vector3(-span/2,0,0).applyMatrix4(transform)
  const east=new Vector3(span/2,0,0).applyMatrix4(transform)
  assert.ok(west.distanceTo(ecef(...c.west,c.geoid))<.1)
  assert.ok(east.distanceTo(ecef(...c.east,c.geoid))<.1)
  assert.ok(c.clearance>=40&&c.clearance<c.height)
 }
})
test('only a matched bridge tower can replace a mapped footprint',()=>{
 const tower={lat:40.707269,lon:-73.998335}
 assert.equal(replacesTower({class:'bridge_structure',height:82.9},tower),true)
 assert.equal(replacesTower({class:'apartments',height:82.9},tower),false)
 assert.equal(replacesTower({class:'bridge_structure',height:14},tower),false)
 assert.equal(replacesTower({class:'bridge_structure',height:82.9},{...tower,lon:-74}),false)
})
test('all bridge components fit one instanced draw with progressively finer geometry',()=>{
 for(const c of crossings){
  const {mesh,counts}=makeBridge(c)
  assert.ok(mesh.isInstancedMesh)
  assert.ok(mesh.instanceMatrix.array.every(Number.isFinite))
  assert.ok(counts[0]>20&&counts[1]>counts[0]&&counts[2]>counts[1])
  assert.ok(counts[2]<2000)
  assert.equal(mesh.instanceMatrix.count,counts[2])
  assert.ok(mesh.instanceColor.array.every(n=>n>=0&&n<=1))
 }
})
test('a camera above the river reuses one model and a far-away view allocates none',()=>{
 const bridges=new Bridges(),scene=new Scene(),camera=new PerspectiveCamera(50,1,.5,60000)
 camera.up.set(0,0,-1)
 camera.lookAt(0,-1,0)
 const near=viewInSpace(camera,localFrame({lat:40.705688,lon:-73.996345},460))
 const away=viewInSpace(camera,localFrame({lat:40.6,lon:-74.5},800))
 const sun=new Vector3(0,1,0)
 assert.equal(bridges.add(scene,away,720,sun),0)
 assert.equal(bridges.bytes,0)
 assert.ok(bridges.add(scene,near,720,sun)>0)
 const [model]=scene.children
 assert.ok(bridges.bytes>0)
 scene.clear()
 bridges.add(scene,near,720,sun)
 assert.equal(scene.children[0],model)
 let released=0
 model.geometry.addEventListener('dispose',()=>released++)
 bridges.dispose()
 assert.equal(released,1)
 assert.equal(bridges.bytes,0)
})

test('tower foundations extend across the deck instead of along the road',async()=>{
 const {Matrix4,Box3}=await import('three')
 for(const crossing of crossings){
  const {mesh}=makeBridge(crossing)
  const {span}=bridgeFrame(crossing)
  const m=new Matrix4(),size=new Vector3()
  let foundations=0
  for(let i=0;i<mesh.count;i++){
   mesh.getMatrixAt(i,m)
   if(Math.abs(Math.abs(m.elements[12])-span/2)>.1||m.elements[13]>24)continue
   const box=new Box3(new Vector3(-.5,-.5,-.5),new Vector3(.5,.5,.5)).applyMatrix4(m)
   if(box.min.y> -3)continue
   box.getSize(size)
   assert.ok(size.x<20&&size.z>crossing.deck,crossing.name)
   foundations++
  }
  assert.equal(foundations,2)
 }
})
