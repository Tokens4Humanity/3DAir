import {chromium} from 'playwright'
import fs from 'node:fs/promises'
import assert from 'node:assert/strict'
const [name='diagnose',flight='UAL1558&t=63&sun=day']=process.argv.slice(2)
const dir='.local/qa/'+name
await fs.mkdir(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
const issues=[]
try{
 const page=await browser.newPage({viewport:{width:1540,height:922},reducedMotion:'reduce'})
 page.on('pageerror',e=>issues.push(e.message.split('?')[0].slice(0,125)))
 page.on('console',m=>{if(m.type()==='error')issues.push(m.text().split('?')[0].slice(0,140))})
 await page.goto('http://127.0.0.1:5183/?replay='+flight+'&pause=1')
 await page.waitForFunction(()=>window.airQA?.active?.flying&&window.airQA.world?.last?.progress>=1)
 await page.waitForTimeout(1400)
 const grab=async (label,full=false)=>{
  await page.waitForTimeout(250)
  await page.screenshot({path:dir+'/'+label+'.png',clip:full?undefined:{x:12,y:88,width:1200,height:199}})
 }
 console.log(await page.evaluate(()=>{
  const a=window.airQA.world.atmo
  window.bits=[a.density.x,a.density.y,a.density.z,a.extra[0].z,a.extra[1].z]
  window.apply=mask=>{
   ;[a.density.x,a.density.y,a.density.z,a.extra[0].z,a.extra[1].z]=window.bits.map((v,i)=>mask&(1<<i)?v:0)
  }
  return {h:a.h,clouds:[a.centers,a.extra],decks:window.bits}
 }))
 await grab('all',true)
 for(const i of [0,1,2,4,8,16,24,31]){
  await page.evaluate(i=>window.apply(i),i)
  await grab('mask'+i)
 }
 assert.deepEqual(issues,[])
}finally{await browser.close()}
