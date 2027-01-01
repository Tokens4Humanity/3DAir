import {chromium} from 'playwright'
const [name='cloud',replay='DAL988',kind='regular']=process.argv.slice(2)
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--ignore-gpu-blocklist','--use-angle=metal']})
const page=await browser.newPage({viewport:kind==='4k'?{width:3840,height:2160}:{width:1480,height:852}})
page.on('pageerror',e=>console.log(e.message.split('?')[0].slice(0,200)))
page.on('console',m=>{if(['warning','error'].includes(m.type()))console.log(m.text().split('?')[0].slice(0,165))})
try{
 await page.goto('http://127.0.0.1:5183/?resolution='+(kind==='4k'?'4k':'1080p')+'&replay='+replay,{waitUntil:'domcontentloaded'})
 await page.waitForFunction(()=>window.airQA?.world.last?.progress>=1,null,{timeout:35000})
 await page.click('#pause')
 await page.waitForTimeout(4300)
 for(const [key,low,mid,high,preset,lighting] of [
  ['actual',null,null,null,'front','local'],['high',0,0,.88,'front','local'],['broken',.51,.18,.38,'front','day'],
  ['dense',.96,.79,.78,'front','local'],['tail',.46,.36,.78,'tail','golden'],['above',.54,.18,.2,'above','local']
 ]){
  await page.evaluate(({low,mid,high,preset,lighting})=>{
   const w=window.airQA.world
   if(low!=null){w.atmo.target=null;w.atmo.extra.forEach(v=>v.z=0);w.atmo.centers.x=w.atmo.base+1.55;w.atmo.centers.y=w.atmo.base*.35+4.8;w.atmo.centers.z=11.2;w.atmo.depths.x=.79;w.atmo.depths.y=.68;w.atmo.depths.z=.87;w.atmo.density.x=low;w.atmo.density.y=mid;w.atmo.density.z=high}
   w.pose(preset,true);w.atmo.lighting=lighting
  },{low,mid,high,preset,lighting})
  await page.waitForTimeout(600)
  const data=await page.evaluate(async()=>{
    const w=window.airQA.world
    const t0=performance.now()
    let frames=0
    while(performance.now()-t0<1300){await new Promise(r=>requestAnimationFrame(r));frames++}
    return [Math.round(frames*10000/(performance.now()-t0))/10,w.atmo.density,w.last.agl,w.aircraft.rig?.state]
  })
  console.log(key,data)
  await page.screenshot({path:'.local/qa/'+name+'-'+key+'.png',timeout:30000})
 }
}finally{await browser.close()}
