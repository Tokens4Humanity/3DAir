// Run against npm run dev. Use actual pointer, keyboard, touch and range
// input events. No telemetry or map requests are needed by the library.
import {chromium} from 'playwright'
import fs from 'node:fs/promises'
import assert from 'node:assert/strict'
const dir='.local/qa/'+(process.argv[2]||'studio-systems')
await fs.mkdir(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=metal','--mute-audio']})
const issues=[]
try{
for(const phone of [false,true]){
 const page=await browser.newPage({viewport:phone?{width:390,height:844}:{width:1460,height:908},isMobile:phone,hasTouch:phone})
 page.setDefaultTimeout(15500)
 page.on('pageerror',e=>issues.push(e.message))
 page.on('console',m=>{if(m.type()==='error')issues.push(m.text().slice(0,120))})
 const shot=async label=>{
  await page.locator('#aircraft[data-ready]').waitFor()
  await page.waitForTimeout(100)
  await page.screenshot({path:dir+'/'+(phone?'m-':'d-')+label+'.png'})
 }
 const tap=selector=>phone?page.locator(selector).tap():page.locator(selector).click()
 const hold=(key,n)=>page.waitForFunction(([k,n])=>window.hangarQA.controls.position[k]===n,[key,n])
 const key=s=>page.keyboard.press(s)
 const active=()=>page.waitForFunction(()=>window.hangarQA?.air?.body&&document.querySelector('#aircraft').dataset.ready)
 const state=()=>page.evaluate(()=>{
  const {lighting,view,controls,air}=hangarQA
  return {pose:controls.position,goal:controls.goal,dark:view.dark,zoom:view.zoom,
   active:lighting.lamps.visible,nav:lighting.emitters.filter(e=>e.nav&&e.core.visible).length,
   landing:lighting.emitters.filter(e=>e.landing&&e.core.visible).length,
   phase:controls.phase,err:air.renderer.getContext().getError()}
 })
 const base='http://127.0.0.1:5183/fleet.html?model='
 await page.goto(base+'a221-delta');await active();await shot('day')
 assert.equal((await state()).active,false)
 if(phone)await tap('#theme');else await key('d')
 await shot('night')
 let frame=await state()
 assert.ok(frame.dark&&frame.active&&frame.nav>=2&&!frame.landing)
 await tap('#adjust')
 for(const button of ['#theme','#theme','#sound','#sound']){
  await tap(button)
  assert.ok(await page.locator('#systems').isVisible())
 }
 if(phone)await tap('#gear');else await key('g')
 await page.waitForFunction(()=>hangarQA.controls.position.gear>.26)
 await shot('lowering')
 const from=(await state()).pose.gear
 await tap('#gear')
 await page.waitForFunction(v=>hangarQA.controls.position.gear<v,from)
 await hold('gear',0)
 if(phone)await tap('#spin');else await key('e')
 if(phone)await tap('#flaps');else await key('v')
 await tap('#gear')
 await Promise.all(['gear','flaps','spin'].map(s=>hold(s,1)))
 await shot('all')
 frame=await state()
 assert.ok(frame.landing>0&&frame.nav>=2)
 await page.waitForTimeout(135)
 assert.notEqual(frame.phase,(await state()).phase)
 await tap('#front');await shot('lights')
 for(const part of ['engine','wing','nose','main']){
  await tap('[data-part='+part+']')
  await page.waitForTimeout(985)
  assert.ok((await state()).zoom>1.3,part)
  await shot(part)
 }
 await tap('#home')
 for(const stop of ['takeoff','approach','clean','landing']){
  await tap('[data-stop='+stop+']')
  const target=await page.evaluate(s=>hangarQA.controls.detents[s]||0,stop)
  assert.equal((await state()).goal.flaps,target)
  assert.equal(await page.locator('[data-stop='+stop+']').getAttribute('aria-pressed'),'true')
 }
 for(const [part,v] of [['spin',.62],['flaps',.27],['gear',.48]]){
  const r=page.locator('#'+part+'Range'),b=await r.boundingBox()
  if(phone)await page.touchscreen.tap(b.x+9+v*(b.width-18),b.y+b.height/2)
  else{
   await page.mouse.move(b.x+b.width-9,b.y+b.height/2)
   await page.mouse.down()
   await page.mouse.move(b.x+9+v*(b.width-18),b.y+b.height/2,{steps:10})
   await page.mouse.up()
  }
  const pos=(await state()).pose[part]
  assert.ok(Math.abs(pos-v)<.04,part+' '+pos+' vs '+v)
  assert.equal(+await r.inputValue(),Math.round(pos*100))
 }
 await tap('[data-part=main]')
 await page.waitForTimeout(1040)
 const saved=await state(),savedUrl=page.url()
 assert.ok(savedUrl.includes('dark=1')&&savedUrl.includes('point='))
 await page.waitForTimeout(500)
 assert.deepEqual((await state()).pose,saved.pose)
 await shot('hold')
 await page.reload();await active();await shot('restore')
 frame=await state()
 assert.deepEqual(frame.pose,saved.pose)
 assert.ok(frame.dark&&Math.abs(frame.zoom-saved.zoom)<.0001)
 assert.equal(frame.err,0)
 await tap('#theme')
 await tap('#home')
 await tap('#adjust')
 await page.locator('#gearRange').focus();await key('Home')
 await hold('gear',0)
 await key('ArrowRight');await hold('gear',.01)
 assert.equal((await state()).zoom,1)
 await key('Escape')
 assert.ok(await page.locator('#systems').isHidden())
 await page.goto(base+'ask21&spin=1&flaps=1&gear=1')
 await active();await tap('#adjust');await shot('fixed')
 assert.equal(await page.locator('#driveLabel').textContent(),'Unpowered')
 for(const k of ['spin','gear','flaps'])assert.ok(await page.locator('#'+k).isDisabled())
 assert.equal((await state()).err,0)
 console.log('PASS',phone?'mobile':'desktop','independent controls, light and dark, reversal, scrub, positions and reload')
 await page.close()
}
assert.deepEqual(issues,[])
}finally{await browser.close()}
