import {chromium} from 'playwright'
import fs from 'node:fs/promises'
import assert from 'node:assert/strict'
import {stations} from '../src/registration.js'
const [name='private-review',...chosen]=process.argv.slice(2)
const dir='.local/qa/'+name
await fs.mkdir(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=metal']})
const issues=[]
try{
 const page=await browser.newPage({viewport:{width:1045,height:480}})
 page.on('pageerror',e=>issues.push(e.message))
 page.on('console',m=>{if(['warning','error'].includes(m.type()))issues.push(m.text().slice(-270))})
 await page.goto('http://127.0.0.1:5183/tests/inspect.html')
 await page.waitForFunction(()=>window.show!=null)
 for(const model of chosen.length?chosen:Object.keys(stations)){
  for(const sign of [-1,1]){
   const state=await page.evaluate(async({model,spec,sign})=>{
    window.registration=sign===-1?'N783DZ':'PR-SYZ'
    await window.show(model,null,-90,0,1.17)
    const air=window.inspectAircraft
    air.toggle(true)
    const [z,y,w]=spec
    const aim=air.pivot.position.clone().set(0,y,z).applyMatrix4(air.body.matrixWorld)
    const v=aim.clone();v.x+=13*sign;v.y+=1;v.z-=1.1
    const fov=2*Math.atan(w*2.85/(26*air.camera.aspect))*180/Math.PI
    air.draw({gs:188,roll:0,track:0,heading:0,rate:0},v,fov,4200,aim,0)
    return [air.lettered,air.painted,air.renderer.getContext().getError()]
   },{model,sign,spec:stations[model]})
   assert.deepEqual(state,[true,true,0],model)
   await page.screenshot({path:dir+'/'+model+(sign===-1?'-l':'-r')+'.png'})
  }
 }
 console.log(issues)
 assert.deepEqual(issues,[])
}finally{await browser.close()}
