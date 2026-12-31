import {chromium} from 'playwright'
import sharp from 'sharp'
import fs from 'node:fs/promises'
const keys=process.argv.slice(2)
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--ignore-gpu-blocklist','--use-angle=metal']})
try{
const page=await browser.newPage({viewport:{width:keys.length?1350:430,height:keys.length?810:250}})
page.on('pageerror',e=>console.log(e.message))
page.on('console',m=>{if(['warning','error'].includes(m.type()))console.log(m.text().slice(0,200))})
await page.goto('http://127.0.0.1:5183/tests/inspect.html')
await page.waitForFunction(()=>window.show!=null)
const c=await page.evaluate(()=>window.c)
const list=keys.length?keys:Object.keys(c.aircraft)
const sheet=[]
for(const [i,spec] of list.entries()){
 const [key,op,a,e,z]=spec.split(':')
 const p=c.paint[key]||{}
 const chosen=op==='blank'?null:op||['DAL','UAL','EZY','DLH','ACA','SWR','BAW','UAE'].find(a=>p[a])||Object.keys(p)[0]||null
 const meta=await page.evaluate(([k,o,a,e,z])=>window.show(k,o,a,e,z),[key,chosen,+a||-62,+e||14,+z||1])
 console.log(key,chosen,meta)
 const buf=await page.screenshot({path:'.local/qa/'+spec.replaceAll(':','_')+'.png'})
 if(!keys.length)sheet.push({input:buf,top:Math.floor(i/4)*250,left:i%4*430})
}
if(sheet.length)await sharp({create:{width:1720,height:250*Math.ceil(sheet.length/4),channels:3,background:'white'}}).composite(sheet).resize(1720).jpeg({quality:90}).toFile('.local/qa/fleet.jpg')
}finally{await browser.close()}
