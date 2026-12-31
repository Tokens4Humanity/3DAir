import {chromium} from 'playwright'
import fs from 'node:fs/promises'
import assert from 'node:assert/strict'
const dir='.local/qa/'+(process.argv[2]||'reflections')
await fs.mkdir(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=metal']})
const issues=[]
try{
 for(const [name,replay] of [['clean','DAL988&t=180&sun=day'],['overcast','UAL1558&t=63&sun=day'],['evening','DAL1420&t=86'],['city','DAL2702&t=256&sun=night']]){
  const page=await browser.newPage({viewport:{width:1540,height:922},reducedMotion:'reduce'})
  page.on('pageerror',e=>issues.push(e.message.split('?')[0].slice(0,125)))
  page.on('console',m=>{if(m.type()==='error')issues.push(m.text().split('?')[0].slice(0,140))})
  const url='http://127.0.0.1:5183/?replay='+replay+'&pause=1&reflection=fixed'
  await page.goto(url)
  await page.waitForFunction(()=>window.airQA?.active?.flying&&window.airQA.world?.last?.progress>=1)
  await page.waitForTimeout(name==='city'?5200:2200)
  const capture=stage=>page.screenshot({path:dir+'/'+name+'-'+stage+'.png'})
  await capture('fixed')
  await page.evaluate(()=>{window.airQA.world.aircraft.fixedProbe=false})
  await page.waitForTimeout(540)
  await capture('dynamic')
  const prop=()=>page.evaluate(()=>{
   const a=window.airQA.world.aircraft
   return [a.skyReflections?.updates,a.renderer.info.memory.textures,a.renderer.info.programs.length]
  })
  console.log(name,await prop())
  if(name==='clean'){
   await page.mouse.move(388,506)
   for(let i=0;i<9;i++)await page.mouse.wheel(0,-505)
   await page.waitForTimeout(970)
   await capture('close')
   for(const light of ['golden','night','day','golden','night','day','golden','night','day']){
    await page.locator('#lighting').selectOption({value:light},{force:true})
    await page.waitForTimeout(260)
    if((await prop())[0]<5)await capture('close-'+light)
    console.log(light,await prop())
   }
  }
  await page.close()
 }
 assert.deepEqual(issues,[])
}finally{await browser.close()}
