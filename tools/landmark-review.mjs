import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const b=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=metal']})
const page=await b.newPage({viewport:{width:1540,height:906},reducedMotion:'reduce'})
page.on('pageerror',e=>console.log(e.message.slice(0,200)))
page.on('console',e=>{if(e.type()==='error')console.log(e.text().slice(0,120).split('?')[0])})
const name=process.argv[2]||'land'
const list=process.argv.slice(3)
try{
 for(let [i,r] of (list.length?list:['DAL1420&t=86','DAL2702&t=170','BAW6RB&t=348','DAL1226&t=474']).entries()){
  await page.goto('http://127.0.0.1:5183/?replay='+r+'&names=1&pause=1&sun=day',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.airQA?.active?.flying&&window.airQA?.world.last?.progress>=1&&window.airQA?.world.names.entries.length>0,null,{timeout:27000})
  const shot=async n=>{
   const info=await page.evaluate(()=>[window.airQA.world.names.entries.length, Array.from(document.querySelectorAll('.geolabel')).map(v=>v.innerText.replace('\n',' '))])
   console.log(n,info)
   await page.screenshot({path:'.local/qa/'+name+'-'+n+'.png'})
  }
  await page.waitForTimeout(3800)
  await shot(i+'-front')
  await page.locator('#view').click();await page.locator('[data-camera=tail]').click()
  await page.waitForTimeout(2800)
  await shot(i+'-tail')
  if(!i){
   await page.setViewportSize({width:390,height:844})
   await page.waitForTimeout(1600);await shot(i+'-phone')
   await page.setViewportSize({width:1540,height:906})
  }
  await page.locator('#layers').click();await page.locator('#names3d').uncheck()
  await page.waitForTimeout(160)
  assert.equal(await page.locator('.geolabel').count(),0)
 }
}finally{await b.close()}
