import {chromium} from 'playwright'
import fs from 'node:fs/promises'
import assert from 'node:assert/strict'
const dir='.local/qa/'+(process.argv[2]||'zoom')
await fs.mkdir(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=metal']})
const errors=[]
try{
for(const library of [false,true]){
 const page=await browser.newPage({viewport:{width:1360,height:840},reducedMotion:'reduce'})
 const key=library?'studio':'flight'
 page.on('pageerror',err=>errors.push(err.message.slice(0,100)))
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text().split('?')[0].slice(0,100))})
 await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async v=>{window.copied=v}}}))
 await page.goto('http://127.0.0.1:5183/'+(library?'fleet.html':'?replay=DAL988&sun=day&t=180&pause=1'))
 async function ready(){
  if(library)await page.waitForFunction(()=>new URLSearchParams(location.search).has('model')&&!document.querySelector('#info').disabled)
  else await page.waitForFunction(()=>window.airQA?.active?.flying&&window.airQA.world?.last?.progress>=1&&document.body.innerText.includes('DAL988'))
  await page.waitForTimeout(library?450:1900)
 }
 await ready()
 const pose=()=>page.evaluate(library=>{
  const q=new URLSearchParams(location.search)
  if(library)return {scale:+q.get('z')||1}
  const {cam,magnification,last,aircraft}=window.airQA.world
  return {z:cam.z,scale:1/cam.z,lens:magnification,apparent:last.apparent,distance:last.distance,span:aircraft.span}
 },library)
 const capture=async name=>page.screenshot({path:dir+'/'+key+'-'+name+'.png'})
 const wheel=async n=>{
  await page.mouse.move(680,420)
  for(let i=0;i<Math.abs(n);i++){await page.mouse.wheel(0,-510*Math.sign(n));await page.waitForTimeout(35)}
  await page.waitForTimeout(library?400:1200)
 }
 const before=await pose()
 await capture('initial')
 await wheel(4)
 const middle=await pose()
 await capture('oldlimit')
 await wheel(4)
 await capture('closer')
 await wheel(9)
 await capture('maximum')
 const after=await pose()
 console.log(key,JSON.stringify({before,middle,after}))
 assert.ok(after.scale>=(library?95.9:31.95))
 if(!library){
  assert.ok(after.apparent>before.apparent*31.8)
  assert.ok(after.distance>after.span*.69)
  assert.ok(Math.abs(after.distance-middle.distance)<.04)
  await page.locator('#view').click()
  await page.locator('#copy').click()
  const url=await page.evaluate(()=>window.copied)
  assert.match(url,/zoom=0.03125/)
  await page.goto(url)
 }else await page.reload()
 await ready()
 await capture('restored')
 assert.ok(Math.abs((await pose()).scale-after.scale)<.02)
 await wheel(-7)
 await capture('out')
 assert.ok((await pose()).scale<after.scale/4)
 if(library)await page.keyboard.press('Home')
 else await page.mouse.dblclick(680,420)
 await page.waitForTimeout(1100)
 await capture('reset')
 assert.ok(Math.abs((await pose()).scale-1)<.01)
 if(!library){
  await page.locator('#view').click()
  await page.locator('#inspect').click()
  await page.mouse.click(680,420)
  await page.waitForTimeout(990)
  assert.ok(await page.evaluate(()=>window.airQA.world.focusPoint))
  await wheel(13)
  await capture('detail')
  assert.ok((await pose()).lens>95.9)
 }
 await page.close()
}
assert.deepEqual(errors,[])
}finally{await browser.close()}
