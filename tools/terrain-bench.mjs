import {chromium} from 'playwright'
const [name='ref',target='DAL1226&t=453',density='.0002',factor='17',error='7.5',fovea='.52',progress='.36',cache='1270']=process.argv.slice(2)
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--ignore-gpu-blocklist','--use-angle=metal']})
const page=await browser.newPage({viewport:{width:3840,height:2160}})
page.on('pageerror',e=>console.log(e.message.split('?')[0]))
page.on('console',e=>{if(e.type()==='error')console.log(e.text().split('?')[0].slice(0,200))})
let tiles=0,bytes=0
page.on('response',r=>{if(/googleapis/.test(r.url())){tiles++;bytes+=Number(r.headers()['content-length'])||0}})
try{
 await page.goto('http://127.0.0.1:5183/?resolution=4k&replay='+target,{waitUntil:'domcontentloaded'})
 await page.waitForFunction(()=>window.airQA?.world.photo,null,{timeout:35000})
 await page.evaluate(([start,density,factor,error,cone,fraction,cache])=>{
  const {world:w,active:a}=window.airQA
  Object.assign(w.photo,{dynamicScreenSpaceErrorHeightFalloff:.98,dynamicScreenSpaceErrorDensity:+density,dynamicScreenSpaceErrorFactor:+factor,maximumScreenSpaceError:+error,foveatedConeSize:+cone,progressiveResolutionHeightFraction:+fraction,cacheBytes:cache*1048576})
  a.ms=start*1000;a.paused=true
  w.atmo.enabled=false
 },[Number(target.split('&t=')[1])||30,density,factor,error,fovea,progress,cache])
 await page.waitForFunction(()=>window.airQA?.active?.flying&&window.airQA?.world.last?.progress>=1,null,{timeout:35000})
 const t0=Date.now()
 for(const n of [1,2,3,4]){
  console.log(n,await page.evaluate(async()=>{
   let w=window.airQA.world
   const tm=[],start=performance.now();let t0=start
   while(performance.now()-start<5000){const t=await new Promise(r=>requestAnimationFrame(r));tm.push(t-t0);t0=t}
   const p=w.photo,s=p.statistics
   return [(1000*tm.length/(t0-start)).toFixed(1),s.selected,s.numberOfCommands,Math.round(p.totalMemoryUsageInBytes/1048576),s.numberOfPendingRequests,p.tilesLoaded,p._dynamicScreenSpaceErrorComputedDensity]
  }),tiles,Math.round(bytes/1048576),'MB',Date.now()-t0)
  if([1,4].includes(n))await page.screenshot({path:'.local/qa/'+name+'-'+n+'.png'})
 }
}finally{await browser.close()}
