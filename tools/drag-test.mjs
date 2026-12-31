import {chromium} from 'playwright'
import fs from 'node:fs/promises'
import assert from 'node:assert/strict'
const dir='.local/qa/'+(process.argv[2]||'drag')
await fs.mkdir(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
const errors=[]
try{
for(const library of [true,false]){
 const page=await browser.newPage({viewport:{width:1296,height:800},reducedMotion:'reduce'})
 const key=library?'studio':'flight'
 page.on('pageerror',err=>errors.push(err.message.slice(0,100)))
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text().split('?')[0].slice(0,130))})
 await page.goto('http://127.0.0.1:5183/'+(library?'fleet.html':'?replay=DAL988&sun=day&t=180&pause=1'))
 if(library)await page.waitForFunction(()=>new URLSearchParams(location.search).has('model')&&!document.querySelector('#info').disabled)
 else await page.waitForFunction(()=>window.airQA?.active?.flying&&window.airQA.world?.last?.progress>=1&&document.body.innerText.includes('DAL988'))
 await page.waitForTimeout(library?450:2600)
 const pose=()=>page.evaluate(library=>{
  const q=new URLSearchParams(location.search)
  if(library)return {a:q.has('a')?+q.get('a'):-60,e:q.has('e')?+q.get('e'):12}
  const {a,e}=window.airQA.world.cam
  return {a,e}
 },library)
 const capture=async name=>page.screenshot({path:dir+'/'+key+'-'+name+'.png'})
 await capture('initial')
 for(const [label,x,y] of [['right',96,0],['up',0,-84],['left',-96,0],['down',0,84]]){
  const before=await pose()
  await page.mouse.move(655,376)
  await page.mouse.down({button:'left'})
  await page.mouse.move(655+x,376+y,{steps:10})
  await page.waitForTimeout(library?120:620)
  await capture(label)
  await page.mouse.up({button:'left'})
  const after=await pose()
  console.log(key,label,JSON.stringify(before),JSON.stringify(after))
  assert.ok(x?Math.sign(x)*(after.a-before.a)>15:Math.abs(after.a-before.a)<1.5)
  assert.ok(y?Math.sign(y)*(after.e-before.e)>11:Math.abs(after.e-before.e)<1.5)
  await page.mouse.move(602,370)
  await page.waitForTimeout(140)
  const released=await pose()
  assert.ok(Math.abs(after.a-released.a)<1&&Math.abs(after.e-released.e)<1)
 }
 {
  for(const [name,positive,prop] of [['Right',1,'a'],['Up',-1,'e'],['Left',-1,'a'],['Down',1,'e']]){
   const before=await pose()
   await page.locator(library?'#aircraft':'#orbit').focus()
   await page.keyboard.press('Arrow'+name)
   await page.waitForTimeout(500)
   assert.ok(positive*((await pose())[prop]-before[prop])>4)
  }
  console.log('Keyboard direction verified')
 }
 await page.close()
}
assert.deepEqual(errors,[])
}finally{await browser.close()}
