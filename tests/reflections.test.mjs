import {test} from 'node:test'
import assert from 'node:assert/strict'
import {LessEqualCompare,Mesh,PerspectiveCamera,Scene,Vector3} from 'three'
import {localFrame} from '../src/earth/geodesy.js'
import {Skyline} from '../src/earth/skyline.js'

function fixture(){
 const scene=new Scene(),mesh=new Mesh()
 const frame=localFrame({lat:40.713,lon:-74.013},385)
 mesh.position.copy(frame.center)
 scene.add(mesh)
 scene.matrixAutoUpdate=false
 scene.matrix.copy(frame.toLocal)
 let target={}
 const renderer={getRenderTarget:()=>target,setRenderTarget:t=>target=t,clear(){},
  render(scene,camera){
   assert.ok(scene.overrideMaterial.isMeshDepthMaterial)
   assert.ok(camera.isOrthographicCamera)
   assert.equal(scene.children.length,1)
  }}
 return {renderer,scene,plan:{frame,agl:415,now:0,height:810,sun:new Vector3(.6,.8,.5),reflective:true}}
}

test('the skyline covers only the local district and stays fixed through turns and origin changes',()=>{
 const {scene,renderer,plan}=fixture()
 const atlas=new Skyline(),cam=new PerspectiveCamera()
 const before=renderer.getRenderTarget()
 atlas.update(renderer,scene,plan)
 assert.equal(atlas.captures,1)
 assert.equal(renderer.getRenderTarget(),before)
 assert.equal(scene.overrideMaterial,null)
 assert.ok(atlas.bytes>0&&atlas.bytes<=5*1024**2)
 assert.equal(atlas.target.depthTexture.compareFunction,LessEqualCompare)
 assert.equal(atlas.strength,1)
 atlas.update(renderer,scene,{...plan,agl:830,frame:localFrame({lat:40.713,lon:-74.013},800)})
 assert.ok(atlas.strength>0&&atlas.strength<1)
 atlas.update(renderer,scene,plan)
 const ground=plan.frame.center.clone().addScaledVector(plan.frame.up,-plan.agl)
 const project=(p,frame=plan.frame)=>p.clone().applyMatrix4(frame.toLocal).applyMatrix4(cam.matrixWorldInverse)
  .applyMatrix4(atlas.forEye(frame,cam))
 const center=project(ground)
 assert.ok(Math.abs(center.x-.5)<.002&&Math.abs(center.y-.5)<.002)
 const roof=ground.clone().addScaledVector(plan.frame.up,417)
 assert.ok(project(roof).z<center.z&&project(roof).z>0)
 const east=ground.clone().addScaledVector(plan.frame.east,500)
 assert.ok(project(east).x>.59)
 assert.ok(project(ground.clone().addScaledVector(plan.frame.east,4500)).x>1)
 cam.position.set(140,52,-12)
 cam.lookAt(0,-40,0)
 cam.updateMatrixWorld()
 const next=localFrame({lat:40.71352,lon:-74.0125},402)
 atlas.update(renderer,scene,{...plan,frame:next,now:1000})
 assert.equal(atlas.captures,1)
 assert.ok(project(ground,next).distanceTo(center)<1e-8)
 atlas.dispose()
 assert.equal(atlas.bytes,0)
})

test('skyline depth is absent for distant, dark, overhead-only and low resolution views',()=>{
 const {scene,renderer,plan}=fixture()
 const atlas=new Skyline()
 for(const option of [{reflective:false},{sun:new Vector3(0,1,-.2)},{height:390},{agl:955},{agl:2500},{high:false}]){
  atlas.update(renderer,scene,{...plan,...option})
  assert.equal(atlas.bytes,0)
 }
 atlas.update(renderer,scene,plan)
 const block=scene.children[0]
 scene.clear()
 const next=new Mesh()
 scene.add(next)
 atlas.update(renderer,scene,{...plan,now:40,streaming:true})
 assert.equal(atlas.captures,1)
 assert.ok(atlas.pending)
 atlas.update(renderer,scene,{...plan,now:1500})
 assert.equal(atlas.captures,2)
 assert.ok(!atlas.pending)
 scene.clear()
 atlas.update(renderer,scene,plan)
 assert.equal(atlas.bytes,0)
 assert.ok(!atlas.pending)
 scene.add(block)
 const before=renderer.getRenderTarget()
 renderer.render=()=>{throw Error('GPU unavailable')}
 assert.throws(()=>atlas.update(renderer,scene,plan),/unavailable/)
 assert.equal(renderer.getRenderTarget(),before)
 assert.equal(scene.overrideMaterial,null)
 atlas.dispose()
})
