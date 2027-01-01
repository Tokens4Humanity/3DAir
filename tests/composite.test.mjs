import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {viewInSpace,localFrame} from '../src/earth/geodesy.js'
import {rayUniforms,EarthRenderer} from '../src/earth/composite.js'

test('atmospheric rays agree with a camera unprojection on the date line and at cruise',()=>{
 for(const [lat,lon,height] of [[70,179.99,180],[-30,-48,11000]]){
  const frame=localFrame({lat,lon},height),cam=new PerspectiveCamera(33,16/9,.5,235000)
  cam.position.set(12,35,42)
  cam.lookAt(-2,3,4)
  const view=viewInSpace(cam,frame)
  const u=rayUniforms(view,1800,height)
  const expected=new Vector3(.7,-.6,0).unproject(cam).sub(cam.position).normalize()
  const ray=new Vector3(.7*u.tanHalf.x,-.6*u.tanHalf.y,-1).normalize()
  const dir=ray.clone().applyMatrix3(u.eyeToEarth)
  assert.ok(dir.distanceTo(expected.clone().transformDirection(frame.toEarth))<1e-8)
  assert.ok(Math.abs(ray.dot(u.eastEye)-expected.x)<1e-8)
  assert.ok(Math.abs(ray.dot(u.upEye)-expected.y)<1e-8)
  assert.ok(Math.abs(ray.dot(u.northEye)+expected.z)<1e-8)
  assert.ok(Math.abs(u.heightKm-(height+35)*.001)<1e-8)
  assert.ok(u.eyeKm.clone().multiplyScalar(1000).distanceTo(view.eye)<1e-6)
  for(const metres of [2,500,200000]){
   const z=metres*-ray.z
   const depth=Math.log2(1+z)/Math.log2(1+cam.far)
   assert.ok(Math.abs((2**(depth*u.logFar)-1)/-ray.z-metres)<.0001)
  }
 }
})

test('the two views and exterior share one renderer and recover target and viewport after an exception',()=>{
 const canvas={width:1200,height:600}
 const previous={}
 const gl={domElement:canvas,target:previous,autoClear:true,
  getRenderTarget(){return this.target},setRenderTarget(x){this.target=x},
  getViewport(rect){return rect.set(3,4,600,300)},setViewport(rect){this.rect=rect},
  clear(){},clearDepth(){},render(){this.count=(this.count||0)+1}}
 const frame=localFrame({lat:0,lon:0},65)
 const camera=new PerspectiveCamera(50,2,.5,123000)
 const view=viewInSpace(camera,frame)
 const scene=new EarthRenderer(gl,{shader:'',uniforms:{}})
 const drawn=[]
 const surface={render(renderer,v,overhead){
  assert.equal(renderer,gl)
  drawn.push([renderer.target.width,renderer.target.height,overhead])
 }}
 const o={active:true,view,viewport:{},shift:{x:0,y:0},redraw:true,commit(){this.capturedView=view}}
 scene.resize(4)
 scene.draw(surface,view,o,65,()=>{assert.equal(gl.target,null);drawn.push('plane')})
 assert.deepEqual(drawn,[[1200,600,false],'plane',[896,896,true]])
 assert.equal(gl.target,previous)
 assert.equal(gl.autoClear,true)
 // A failure inside the optional inset should leave the aircraft usable.
 let main=0
 o.fail=()=>{o.failed=true;o.active=false}
 const broken={render(r,v,inset){if(inset)throw Error('secondary pass');main++}}
 scene.draw(broken,view,o,65,()=>{})
 assert.equal(o.failed,true)
 assert.equal(gl.target,previous)
 assert.equal(gl.autoClear,true)
 scene.draw(broken,view,o,65,()=>{})
 assert.equal(main,2)
 assert.throws(()=>scene.draw(surface,view,null,65,()=>{throw Error('interrupted')}))
 assert.equal(gl.target,previous)
 assert.equal(gl.autoClear,true)
 assert.equal(gl.rect.x,3)
 scene.dispose()
})
