import {chromium} from 'playwright'
import sharp from 'sharp'
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=metal']})
const page=await browser.newPage({viewport:{width:1480,height:900}})
page.on('pageerror',e=>console.log(e.message.split('?')[0]))
page.on('console',e=>{if(['warning','error'].includes(e.type()))console.log(e.type(),e.text().split('?')[0].slice(0,480))})
const name=process.argv[2]||'shadow'
try{
 await page.goto('http://127.0.0.1:5183/?replay='+(process.argv[3]||'DAL1226&t=584'),{waitUntil:'domcontentloaded'})
 await page.waitForFunction(()=>window.airQA?.world.last?.progress>=1,null,{timeout:20000})
 await page.evaluate(()=>{
  let {active:a,world:w}=window.airQA
  if(!a.paused)document.querySelector('#pause').click()
  document.querySelector('#scrub').value=1
  document.querySelector('#scrub').dispatchEvent(new Event('input'))
  w.atmo.lighting='day'
  w.target={a:-89,e:42,z:1.55}
  w.atmo.enabled=false
 })
 await page.waitForTimeout(7200)
 console.log(await page.evaluate(()=>{const w=window.airQA.world,m=w.atmo.shadow;return [w.last,m.captures,m.failed,m.info,m.origin,w.aircraft.rig?.state,m.pixels.reduce((a,b)=>a+(b>0?1:0),0)]}))
 const shot=async n=>page.screenshot({path:'.local/qa/'+name+'-'+n+'.png'})
 await shot('angle')
 await page.evaluate(()=>{window.airQA.world.target={a:-147,e:81,z:1.86}})
 await page.waitForTimeout(3100)
 await shot('top')
 await page.evaluate(()=>{let w=window.airQA.world;w.atmo.shadow.failed=true})
 await page.waitForTimeout(250)
 await shot('without')
 const frames=await Promise.all(['top','without'].map(k=>sharp('.local/qa/'+name+'-'+k+'.png').raw().toBuffer({resolveWithObject:true})))
 const dim=frames[0].info
 const diff=Buffer.from(frames[0].data.map((v,k)=>Math.min(255,Math.abs(v-frames[1].data[k])*3)))
 await sharp(diff,{raw:{width:dim.width,height:dim.height,channels:dim.channels}}).png().toFile('.local/qa/'+name+'-diff.png')
} catch(error){console.error(error.message.slice(0,180));await page.screenshot({path:'.local/qa/'+name+'-issue.png'});process.exitCode=1}
finally{await browser.close()}
