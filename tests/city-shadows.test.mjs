import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Mesh,PerspectiveCamera,Scene,Vector3} from 'three'
import {localFrame} from '../src/earth/geodesy.js'
import {CityShadows} from '../src/earth/city-shadows.js'

function fixture(){
 const shadows=new CityShadows()
 const scene=new Scene()
 const location={lat:40.71,lon:-74}
 const frame=localFrame(location,200)
 const sun=new Vector3(.6,0,.8)
 scene.matrixAutoUpdate=false
 scene.matrix.copy(frame.toLocal)
 const plane=new Mesh()
 plane.position.copy(frame.center)
 scene.add(plane)
 let previous={}
 const renderer={getRenderTarget:()=>previous,setRenderTarget:t=>previous=t,
  clear(){},render(s,camera){assert.ok(s.overrideMaterial);assert.ok(camera.isOrthographicCamera)}}
 return {scene,shadows,renderer,params:{frame,sun,agl:210,height:720,now:0}}
}

test('city shadows are Earth-fixed across a camera turn, overhead pass and change of origin',()=>{
 const {scene,shadows,renderer,params}=fixture()
 const {frame}=params
 const target=renderer.getRenderTarget()
 shadows.update(renderer,scene,params)
 assert.equal(shadows.captures,1)
 assert.equal(renderer.getRenderTarget(),target)
 assert.equal(scene.overrideMaterial,null)
 const camera=new PerspectiveCamera()
 camera.position.set(0,0,-40);camera.lookAt(0,-10,0);camera.updateMatrixWorld()
 const point=frame.center.clone().addScaledVector(frame.up,-210)
 function sample(current){
  const eye=point.clone().applyMatrix4(current.toLocal).applyMatrix4(camera.matrixWorldInverse)
  return eye.applyMatrix4(shadows.forEye(current,camera))
 }
 const uv=sample(frame)
 assert.ok(Math.abs(uv.x-.5)<.002&&Math.abs(uv.y-.5)<.002&&uv.z>0&&uv.z<1)
 camera.position.set(0,800,0);camera.up.set(0,0,-1);camera.lookAt(0,-210,0);camera.updateMatrixWorld()
 assert.ok(uv.distanceTo(sample(frame))<1e-9)
 const next=localFrame({lat:40.7105,lon:-74.001},208)
 shadows.update(renderer,scene,{...params,frame:next,now:600})
 assert.equal(shadows.captures,1)
 assert.ok(uv.distanceTo(sample(next))<1e-9)
 shadows.dispose()
 assert.equal(shadows.bytes,0)
})

test('a new caster gets a bounded refresh and no lighting pass runs at night or above cruise',()=>{
 const {scene,shadows,renderer,params}=fixture()
 shadows.update(renderer,scene,{...params,sun:new Vector3(0,1,-.4)})
 shadows.update(renderer,scene,{...params,agl:8400})
 assert.equal(shadows.bytes,0)
 shadows.update(renderer,scene,params)
 const mesh=new Mesh()
 mesh.position.copy(params.frame.center);scene.add(mesh)
 shadows.update(renderer,scene,{...params,now:30})
 assert.ok(shadows.pending)
 assert.equal(shadows.captures,1)
 shadows.update(renderer,scene,{...params,now:800})
 assert.equal(shadows.captures,2)
 assert.equal(shadows.pending,false)
 shadows.update(renderer,scene,{...params,sun:new Vector3(-.6,0,.8),now:1250})
 assert.equal(shadows.captures,3)
 scene.clear()
 shadows.update(renderer,scene,{...params,now:1500})
 assert.equal(shadows.bytes,0)
 assert.equal(shadows.pending,false)
})
test('depth submission restores the previous render target and material on failure',()=>{
 const {scene,shadows,renderer,params}=fixture()
 const target=renderer.getRenderTarget(),old=scene.overrideMaterial
 renderer.render=()=>{throw Error('lost')}
 assert.throws(()=>shadows.update(renderer,scene,params),/lost/)
 assert.equal(renderer.getRenderTarget(),target)
 assert.equal(scene.overrideMaterial,old)
 assert.equal(shadows.captures,0)
})

test('a slow stream of city blocks coalesces and includes the last block before sleeping',()=>{
 const {scene,shadows,renderer,params}=fixture()
 for(let i=0;i<10;i++){
  const mesh=new Mesh()
  mesh.position.copy(params.frame.center);scene.add(mesh)
  shadows.update(renderer,scene,{...params,streaming:true,now:i*200})
 }
 assert.ok(shadows.captures<=3)
 shadows.update(renderer,scene,{...params,streaming:false,now:2010})
 assert.equal(shadows.members.size,scene.children.length)
 assert.equal(shadows.pending,false)
})

test('a bridge attached after the skyline pass casts its first shadow in the current local frame',()=>{
 const {scene,shadows,renderer,params}=fixture()
 const bridge=new Mesh()
 bridge.matrixAutoUpdate=false
 bridge.matrix.makeTranslation(...params.frame.center.clone().addScaledVector(params.frame.up,-210).toArray())
 renderer.render=()=>scene.updateMatrixWorld()
 for(const offset of [0,.001]){
  const frame=localFrame({lat:40.71,lon:-74+offset},200)
  scene.remove(bridge)
  scene.matrix.copy(frame.toLocal)
  // The preceding skyline pass draws only the buildings.
  scene.updateMatrixWorld(true)
  scene.add(bridge)
  shadows.clear()
  shadows.update(renderer,scene,{...params,frame})
  const position=new Vector3().setFromMatrixPosition(bridge.matrixWorld)
  const expected=new Vector3().setFromMatrixPosition(bridge.matrix).applyMatrix4(frame.toLocal)
  assert.ok(position.distanceTo(expected)<.001)
 }
 shadows.dispose()
})
