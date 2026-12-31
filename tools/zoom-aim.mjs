import {chromium} from 'playwright'
import fs from 'node:fs/promises'
import assert from 'node:assert/strict'
const dir='.local/qa/'+(process.argv[2]||'detail-wheel')
await fs.mkdir(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=metal']})
const errors=[]
try{
const page=await browser.newPage({viewport:{width:1360,height:840},reducedMotion:'reduce'})
page.on('pageerror',err=>errors.push(err.message.slice(0,100)))
page.on('console',m=>{if(m.type()==='error')errors.push(m.text().split('?')[0].slice(0,100))})
await page.goto('http://127.0.0.1:5183/?replay=DAL988&sun=day&t=180&pause=1')
await page.waitForFunction(()=>window.airQA?.active?.flying&&window.airQA.world?.last?.progress>=1&&document.body.innerText.includes('DAL988'))
await page.waitForTimeout(1400)
const capture=async name=>page.screenshot({path:dir+'/'+name+'.png'})
const wheel=async n=>{
 for(let i=0;i<Math.abs(n);i++){await page.mouse.wheel(0,-510*Math.sign(n));await page.waitForTimeout(40)}
 await page.waitForTimeout(1100)
}
for(const [part,x,y] of [['fan',623,515],['flightdeck',341,460],['fin',912,316],['exit',636,432]]){
 await page.mouse.move(x,y)
 await wheel(8)
 await capture(part)
 console.log(part,await page.evaluate(()=>window.airQA.world.wheel.point?.toArray()))
 assert.ok(await page.evaluate(()=>!!window.airQA.world.wheel.point))
 await wheel(9)
 await capture(part+'-deep')
 await wheel(-14)
 await capture(part+'-wide')
 assert.equal(await page.evaluate(()=>window.airQA.world.wheel.point),null)
 await page.mouse.dblclick(680,420)
 await page.waitForTimeout(620)
}
assert.deepEqual(errors,[])
}finally{await browser.close()}
