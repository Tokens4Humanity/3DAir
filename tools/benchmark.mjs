import {chromium} from 'playwright'
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--ignore-gpu-blocklist','--use-angle=metal']})
const page=await browser.newPage({viewport:{width:3840,height:2160}})
page.on('pageerror',e=>console.log(e.message.split('?')[0]))
page.on('console',e=>{if(e.type()==='error')console.log(e.text().split('?')[0].slice(0,200))})
try{
 await page.goto('http://127.0.0.1:5183/?resolution=4k&replay='+(process.argv[2]||'DAL1226&t=453'),{waitUntil:'domcontentloaded'})
 await page.waitForFunction(()=>window.airQA?.active?.flying&&window.airQA?.world.last?.progress>=1,null,{timeout:35000})
 await page.locator('#pause').click()
 const bench=async mode=>console.log(await page.evaluate(async(mode)=>{
  let w=window.airQA.world
  const p=w.aircraft,pp=w.scene.postProcessStages
  window.drawPlane??=p.draw
  p.draw=mode==='No plane'?()=>{}:window.drawPlane
  p.renderer.shadowMap.enabled=mode!=='No shadows'
  w.atmo.enabled=mode!=='Clear'
  w.atmo.stage.enabled=mode!=='No sky'
  pp.fxaa.enabled=mode!=='No FXAA'
  w.photo.show=mode!=='No ground'
  w.scene.msaaSamples=mode==='Base'||mode==='Warm'?4:mode==='MSAA2'?2:1
  await new Promise(r=>setTimeout(r,1100))
  const interval=[],start=performance.now();let t0=start
  while(performance.now()-start<2250){const t=await new Promise(r=>requestAnimationFrame(r));interval.push(t-t0);t0=t}
  interval.sort((a,b)=>a-b)
  return [mode,(1000*interval.length/(t0-start)).toFixed(1),[.5,.9].map(p=>Math.round(interval[Math.floor(interval.length*p)])),w.photo.statistics?.selected,w.photo.tilesLoaded,p.renderer.info.render.calls,w.scene.msaaSamples]
 },mode))
 for(const m of ['Warm','Warm','Base','MSAA2','MSAA1','No plane','No sky','Clear','No FXAA','No shadows','No ground','Base'])await bench(m)
}finally{await browser.close()}
