import {choose} from './choose.mjs'
import {chromium} from 'playwright'
import fs from 'node:fs/promises'
import assert from 'node:assert/strict'
import {reconcileFlight} from '../server/registry.mjs'
const [name='regional',...selected]=process.argv.slice(2)
const entries=selected.length?selected:['PS-LBR','PR-GUI','PR-YRW','PR-MYX']
const dir='.local/qa/'+name
await fs.mkdir(dir,{recursive:true})
const reports=JSON.parse(await fs.readFile('.local/inspect/regions/brasil.json')).flights.map(reconcileFlight)
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=metal']})
const issues=[]
try{
 const ctx=await browser.newContext({viewport:{width:1540,height:940},reducedMotion:'reduce'})
 const page=await ctx.newPage()
 // Fixture-only traffic. We exercise the viewer with recorded São Paulo
 // positions while loading the actual local meshes, weather and remote tiles.
 await ctx.route('**/api/**',async route=>{
  const u=new URL(route.request().url()),id=u.searchParams.get('q')
  if(['/api/traffic','/api/find'].includes(u.pathname)){
   const now=Date.now(),flights=reports.filter(f=>!id||id===f.id||id===f.reg||id===f.call).map(f=>({...f,at:now-500}))
   return route.fulfill({json:{now,flights}})
  }
  if(['/api/trace','/api/details'].includes(u.pathname))return route.fulfill({json:{points:[]}})
  await route.continue()
 })
 const watch=p=>{
  p.on('pageerror',err=>issues.push(err.message.slice(0,200)))
  p.on('console',m=>{if(m.type()==='error')issues.push(m.text().split('?')[0].slice(0,155))})
 }
 watch(page)
 page.setDefaultTimeout(20000)
 await page.goto('http://127.0.0.1:5183/')
 await page.waitForFunction(()=>window.airQA?.atlas)
 const click=s=>page.locator('#'+s).click()
 const shot=(p,k)=>p.screenshot({path:dir+'/'+k+'.png'})
 await click('regions');await page.getByText('São Paulo',{exact:true}).click()
 await page.waitForFunction(()=>window.airQA.atlas.visible().length>4)
 await page.waitForTimeout(1400)
 await shot(page,'map')
 for(const [j,reg] of entries.entries()){
  const x=reports.find(r=>r.reg===reg)
  assert.ok(x?.equipment)
  await click('query');await page.locator('#query').fill(reg);await page.keyboard.press('Enter')
  await page.waitForFunction(reg=>window.airQA.active?.flying&&window.airQA.active.track.current.reg===reg,reg)
  if(!j){await click('layers');await choose(page,'lighting','day');await click('layers')}
  await page.waitForTimeout(2600)
  const model=await page.evaluate(()=>window.airQA.active.id.id)
  console.log(reg,model,await page.locator('#detail').innerText())
  assert.ok((await page.locator('#detail').innerText()).includes(x.equipment.model))
  assert.ok(await page.evaluate(()=>window.airQA.world.aircraft.lettered&&window.airQA.world.aircraft.painted))
  await shot(page,reg)
  if(!j){
   await click('layers');await page.locator('#sceneSettings .about').click();await shot(page,'info')
   assert.match(await page.locator('#info').innerText(),/ANAC registry/)
   await click('close')
   await click('view');await shot(page,'menu')
  }else await click('view')
  const opened=ctx.waitForEvent('page')
  await click('exterior')
  const tab=await opened
  watch(tab)
  await tab.waitForFunction(id=>document.getElementById('aircraft')?.dataset.ready===id&&document.getElementById('paint')?.getAttribute('aria-pressed')==='true',model)
  await tab.waitForTimeout(580)
  const q=new URL(tab.url()).searchParams
  assert.equal(q.get('model'),model)
  assert.equal(q.get('reg'),reg)
  await shot(tab,reg+'-room')
  await tab.locator('#paint').click()
  await tab.waitForTimeout(320)
  assert.equal(new URL(tab.url()).searchParams.get('base'),'1')
  await shot(tab,reg+'-base')
  await tab.close()
  await page.bringToFront()
  await click('back')
  await page.waitForFunction(()=>!window.airQA.active)
  await page.waitForTimeout(300)
 }
 assert.deepEqual(issues,[])
}catch(e){console.error(e.message.slice(0,260),issues);process.exitCode=1}
finally{await browser.close()}
