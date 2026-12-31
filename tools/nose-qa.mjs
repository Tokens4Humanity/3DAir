import {chromium} from 'playwright'
import fs from 'node:fs/promises'
import assert from 'node:assert/strict'
const [name='exterior',paint='DAL']=process.argv.slice(2)
const dir='.local/qa/'+name
await fs.mkdir(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=metal']})
const issues=[]
try{
 const page=await browser.newPage({viewport:{width:1480,height:910}})
 page.on('pageerror',e=>issues.push(e.message))
 page.on('console',m=>{if(['warning','error'].includes(m.type()))issues.push(m.text().slice(-270))})
 await page.goto('http://127.0.0.1:5183/tests/inspect.html')
 await page.waitForFunction(()=>window.show!=null)
 await page.evaluate(op=>window.show('a320',op==='blank'?null:op,-47,-26),paint)
 const shots={
  head:[0,14.2,2.4,0,9,3.8], brow:[.04,13.74,3.24,2,23,2.22],
  port:[-1.11,13.74,3.24,-57,15,1.9],hinge:[-.35,14.14,3.12,-29,36,.94],
  starboard:[1,13.73,2.4,68,6,3.93],under:[-.85,14.25,1.72,-43,-25,3.6],
  pitot:[-1.68,12.95,2,-53,18,1.09],angle:[-1.87,8.35,1.8,-103,15,1.31],
  overall:[-1.1,12.45,2.48,-55,13,6.8], wheel:[-1,12.08,.56,-68,-18,6.6],
  fan:[-5.75,4.59,.66,0,-1,2.97],spinner:[-5.75,3.9,.68,-3,2,1.1],
  cowl:[-5.75,2.76,.66,-66,6,4.72],service:[-6.75,3,.12,-86,-19,1.6],
  inner:[-5.75,2.85,.56,44,15,4.9], exhaust:[-5.75,1.6,.46,-137,-10,5.2],
  pylon:[-5.75,3.04,1.65,-62,21,3.5],ring:[-6.55,4.2,.65,-26,-4,.64],
  stencil:[-4.74,3.073,.225,90,-19,.98],holes:[-6.54,4.03,.86,23,2,.38]
 }
 for(const [key,pose]of Object.entries(shots)){
  const result=await page.evaluate(({key,pose})=>{
   const air=window.inspectAircraft
   const [x,y,z,az,el,width]=pose
   const aim=air.pivot.position.clone().set(x,z,-y).applyMatrix4(air.body.matrixWorld)
   const a=az*Math.PI/180,e=el*Math.PI/180
   const distance=key==='inner'?3.88:23
   const v=aim.clone().set(Math.sin(a)*Math.cos(e),Math.sin(e),-Math.cos(a)*Math.cos(e)).multiplyScalar(distance).add(aim)
   const f={gs:key==='wheel'?120:360,roll:0,track:0,heading:0,rate:0}
   const fov=2*Math.atan(width/(2*distance*air.camera.aspect))*180/Math.PI
   air.rig.started=false
   air.draw(f,v,fov,key==='wheel'?45:4000,aim,0)
   return [air.renderer.getContext().getError(),air.renderer.info.render.triangles]
  },{key,pose})
  assert.equal(result[0],0)
  if(key==='head')console.log(result)
  await page.screenshot({path:dir+'/'+key+'.png'})
 }
 console.log(issues)
 assert.deepEqual(issues,[])
}finally{await browser.close()}
