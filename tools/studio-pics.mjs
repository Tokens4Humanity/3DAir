import {chromium} from 'playwright'
import fs from 'node:fs/promises'
const [name,...requests]=process.argv.slice(2)
const dir='.local/qa/'+name
await fs.mkdir(dir,{recursive:true})
const b=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--ignore-gpu-blocklist','--use-angle=metal']})
try{
for(let req of requests){
 const [id,query='',view='normal']=req.split(':')
 const [width,height]=({phone:[390,844],normal:[1480,924],short:[844,390],small:[320,568],uhd:[3840,2160]})[view]||[1480,924]
 const page=await b.newPage({viewport:{width,height}})
 page.on('pageerror',err=>console.error(err.message))
 page.on('console',m=>{if(['warning','error'].includes(m.type()))console.log(m.text().slice(0,200))})
 page.on('response',r=>{if(r.status()>=400)console.log(r.status(),new URL(r.url()).pathname)})
 await page.goto('http://127.0.0.1:5183/fleet.html?'+query)
 await page.waitForFunction(()=>location.search.includes('model=')&&document.querySelector('#info:enabled')||!document.querySelector('#status').hidden&&document.querySelector('#status').textContent.startsWith('Couldn'),{},{timeout:20000})
 await page.waitForTimeout(600)
 console.log(id,await page.title(),page.url(),await page.locator('#status').innerText())
 await page.screenshot({path:dir+'/'+id+'.png'})
 await page.close()
}
}finally{await b.close()}
