import {choose} from './choose.mjs'
import {chromium} from 'playwright'
import fs from 'node:fs/promises'
const [name='main',target='live',mode='default']=process.argv.slice(2)
const recorded=!['live','cached'].includes(target)
const mobile=mode==='phone',uhd=mode==='4k'
const viewport=mobile?{width:390,height:844}:uhd?{width:3840,height:2160}:{width:1536,height:936}
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--ignore-gpu-blocklist','--use-angle=metal']})
const page=await browser.newPage({viewport,deviceScaleFactor:1,hasTouch:mobile,isMobile:mobile})
const safe=s=>s.replace(/eyJ[\w.-]{30,}/g,'[token]').replace(/\?[^\s]*/g,'').slice(0,320)
let errors=[]
page.on('pageerror',e=>{errors.push(safe(e.stack));console.log('error',errors.at(-1))})
page.on('console',m=>{if(['warning','error'].includes(m.type())&&errors.length<12)console.log(m.type(),safe(m.text()))})
let count={}
page.on('response',r=>{let u=new URL(r.url());let k=[r.status(),u.host].join(' ');if((count[k]=(count[k]||0)+1)<3&&r.status()>=400)console.log('response',r.status(),u.host,u.pathname.slice(0,75))})
const shot=async label=>{await page.screenshot({path:'.local/qa/'+name+'-'+label+'.png',timeout:45000});console.log('shot',label)}
try{
 if(target==='cached')await page.route('**/api/traffic?*',async(route)=>{
  const data=JSON.parse(await fs.readFile('.local/inspect/ny.json'))
  const dt=Date.now()-data.now
  data.now+=dt;data.flights.forEach(f=>f.at+=dt)
  await route.fulfill({json:data})
 })
 await page.goto('http://127.0.0.1:5183/'+(recorded?'?replay='+(target==='replay'?'DAL988':target):''),{waitUntil:'domcontentloaded'})
 await page.waitForFunction(()=>!!window.airQA,null,{timeout:13000})
 if(!recorded){
  await page.waitForTimeout(3800)
  await shot('map')
  const t=await page.evaluate(()=>{
   let r=window.airQA.atlas.visible().filter(o=>o.x>110&&o.y>128&&o.x<innerWidth-110&&o.y<innerHeight-115)
   let pick=r.find(o=>o.f.type==='A320'&&o.f.call.startsWith('DAL'))||r.find(o=>['A320','A319','B738','A333','B789'].includes(o.f.type)&&/^(UAL|DAL|AAL|JBU)/.test(o.f.call)&&o.f.geo>4000)||r.find(o=>!o.f.type.includes('N'))||r[0]
   return {n:r.length,pick}
  })
  console.log(t)
  if(!t.pick)throw Error('No target available')
  await page.mouse.move(t.pick.x,t.pick.y);await page.waitForTimeout(180);await shot('hover')
  await page.mouse.click(t.pick.x,t.pick.y)
 }
 if(mode==='path'){
  for(const ms of [280,520,600,400,540,580,570,640,700]){await page.waitForTimeout(ms);await shot('fly'+ms+'-'+Object.values(count).reduce((a,b)=>a+b,0));console.log(await page.evaluate(()=>[performance.now(),window.airQA.world.last,window.airQA.world.photo?.tilesLoaded]))}
 }
 await page.waitForFunction(()=>window.airQA?.active?.flying&&window.airQA?.world?.last?.progress>=1,null,{timeout:36000})
 await page.waitForTimeout(uhd?9000:4500)
 const stats=await page.evaluate(async()=>{
  const delta=[];let start=performance.now(),t0=start
  while(performance.now()-start<2100){let t=await new Promise(r=>requestAnimationFrame(r));delta.push(t-t0);t0=t}
  const a=window.airQA.world
  return {fps:(1000*delta.length/(t0-start)).toFixed(1),worstFrame:Math.max(...delta).toFixed(1),scene:a.mode,tiles:a.photo?.statistics?.selected,clouds:[a.atmo.density.x,a.atmo.density.y,a.atmo.density.z],buf:[a.aircraft.canvas.width,a.aircraft.canvas.height]}
 })
 console.log(stats)
 await shot('3d')
 console.log(await page.evaluate(()=>{let {world:w}=window.airQA;return [w.last,w.aircraft.renderer.info.render.triangles,w.photo?.tilesLoaded,w.failedTiles,document.querySelector('#credits').innerText,w.widget.canvas.width,w.aircraft.canvas.width]}))
 if(uhd){await page.keyboard.press('h');await page.waitForTimeout(300);await shot('clean')}
 if(mode==='default'){
  await page.mouse.move(655,300);await page.mouse.down();await page.mouse.move(935,374,{steps:10});await page.mouse.up();await page.mouse.wheel(0,-100)
  await page.waitForTimeout(1200);await shot('orbit')
  await page.locator('#view').click();await page.locator('[data-camera=tail]').click()
  await page.waitForTimeout(2000);await shot('chase')
  await page.locator('#layers').click();await page.locator('#paint').uncheck({timeout:3000}).catch(()=>{})
  await choose(page,'scenery','terrain');await page.waitForTimeout(5800);await shot('terrain')
  await page.locator('#back').click();await page.waitForTimeout(1200);await shot('returned')
 }
 console.log(count,errors.length)
} catch(e){console.error(safe(e.message));await shot('issue');process.exitCode=1}
finally{await browser.close()}
