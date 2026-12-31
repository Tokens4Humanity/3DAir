import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import sharp from 'sharp'
const b=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=metal']})
const [name='detail',query='DAL988&t=180&sun=day&view=side',res]=process.argv.slice(2)
const size=res==='4k'?{width:3840,height:2160}:res==='phone'?{width:390,height:844}:{width:1640,height:954}
const page=await b.newPage({viewport:size,reducedMotion:'reduce',isMobile:res==='phone',hasTouch:res==='phone'})
page.setDefaultTimeout(7500)
const errors=[]
const safe=x=>x.replace(/eyJ[\w.-]{30,}/g,'[token]').replace(/\?[^\s]+/g,'').slice(0,320)
page.on('pageerror',e=>errors.push(safe(e.message)))
page.on('console',e=>{if(e.type()==='error')errors.push(safe(e.text()))})
// Capture the string locally. Preserve the user's OS clipboard in regression runs.
await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async v=>{window.copied=v}}}))
const ready=()=>page.waitForFunction(()=>window.airQA?.world.last?.progress>=1&&window.airQA.active?.flying,null,{timeout:35000})
const wait=ms=>page.waitForTimeout(ms)
const click=s=>page.locator(s)[res==='phone'?'tap':'click']()
const state=fn=>page.evaluate(fn)
const shot=async n=>page.screenshot({path:'.local/qa/'+name+'-'+n+'.png',timeout:15000})
try{
 await page.goto('http://127.0.0.1:5183/?replay='+query+'&pause=1',{waitUntil:'domcontentloaded'})
 await ready()
 await wait(2300)
 assert(await state(()=>window.airQA.active.paused))
 await shot('airplane')
 const pin=await state(()=>{
  const a=window.airQA.world.aircraft
  for(const yy of [.493,.503,.51,.526,.47]){
   for(const xx of [.42,.465,.50,.53,.6])if(a.pick(xx*2-1,1-yy*2))return [xx*innerWidth,yy*innerHeight]
  }
 })
 assert(pin,'No airframe intersection')
 await click('#view');await shot('menu');await click('#inspect')
 await shot('picking')
 if(res==='phone')await page.touchscreen.tap(...pin);else await page.mouse.click(...pin)
 await wait(1350)
 assert(await state(()=>window.airQA.world.focusPoint!=null))
 await shot('zoom')
 if(res!=='phone'){
  await page.mouse.wheel(0,-2300)
  await page.mouse.wheel(0,-2300)
  await wait(2400)
  assert((await state(()=>window.airQA.world.magnification))>8)
 }
 await shot('close')
 await click('#view');await click('#copy')
 const url=await state(()=>window.copied)
 assert.ok(url&&url.includes('focus=')&&url.includes('pause=1'))
 assert(!url.includes('eyJ'))
 console.log('saved',url)
 await page.keyboard.press('Escape')
 assert(await state(()=>!window.airQA.world.focusPoint&&!!window.airQA.active))
 await page.goto(url,{waitUntil:'domcontentloaded'})
 await ready()
 await wait(2900)
 await shot('restored')
 assert(await state(()=>window.airQA.world.focusPoint!=null&&window.airQA.active.paused))
 const actual=await state(()=>[window.airQA.world.power,window.airQA.active.ms])
 assert(Math.abs(actual[0]-new URL(url).searchParams.get('power'))<.01)
 assert(Math.abs(actual[1]/1000-new URL(url).searchParams.get('t'))<.06)
 await click('#view');await click('#inspect')
 await wait(950)
 await shot('reset')
 await click('#back')
 assert.equal(new URL(page.url()).search,'')
 assert.deepEqual(errors,[])
 console.log('PASS',actual)
}catch(e){console.error(safe(e.stack),errors);await shot('failed');process.exitCode=1}
finally{await b.close()}
