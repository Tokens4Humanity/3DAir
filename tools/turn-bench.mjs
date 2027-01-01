// Measure the main view only. Sample visible geometry along ground rays,
// never pixel data, URL strings, or geometry files. Keep the tests replay-only.
import fs from 'node:fs/promises'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const [name='orbit',target='BAW6RB&t=373&sun=day',size='1512x875',variant='']=process.argv.slice(2)
if(!/^[a-z0-9_-]+$/i.test(name)||!/^\d{3,4}x\d{3,4}$/.test(size))throw Error('Use a filename stem and WxH.')
const [width,height]=size.split('x').map(Number)
const dir='.local/qa/follow-perf/'
await fs.mkdir(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
const issues=[]
try{
 const page=await browser.newPage({viewport:{width,height}})
 page.on('pageerror',e=>issues.push(e.message.split('?')[0].slice(0,120)))
 page.on('console',e=>{if(/rendering interrupted|Flight scene failed|Error creating WebGL|Shader Error/i.test(e.text()))issues.push(e.text().split('?')[0].slice(0,110))})
 const net=await page.context().newCDPSession(page)
 await net.send('Network.enable')
 const inflight=new Set()
 let count=0,bytes=0,httpErrors=0
 net.on('Network.responseReceived',({requestId,response})=>{
  if(new URL(response.url).hostname!=='tile.googleapis.com')return
  inflight.add(requestId);count++;if(response.status>=400)httpErrors++
 })
 net.on('Network.loadingFinished',({requestId,encodedDataLength})=>{
  if(inflight.delete(requestId))bytes+=encodedDataLength
 })
 net.on('Network.loadingFailed',({requestId})=>inflight.delete(requestId))
 await page.goto('http://127.0.0.1:5183/?resolution='+(height>=1700?'4k':'1080p')+'&replay='+target,{waitUntil:'domcontentloaded'})
 await page.waitForFunction(()=>window.airQA?.world.photo,null,{timeout:20000})
 const gpu=await page.evaluate(variant=>{
  const w=airQA.world,C=w.C,s=w.scene,c=s.camera,V=C.Cartesian3
  const get=gl=>{
   const ext=gl.getExtension('WEBGL_debug_renderer_info')
   return {preference:gl.getContextAttributes().powerPreference,device:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):'undisclosed',size:[gl.drawingBufferWidth,gl.drawingBufferHeight]}
  }
  window.rows=[];window.targetStart=0;window.stage='entry'
  let rays=[],last=0,t0=0,dt=0,count=0,worst=0
  const delta=new V()
  if(variant==='off'&&document.querySelector('#showOverview')?.checked)document.querySelector('#showOverview').click()
  s.preRender.addEventListener(()=>{
    const ms=performance.now()
    const elapsed=ms-t0
    if(t0&&ms>window.targetStart){dt+=elapsed;count++;worst=Math.max(worst,elapsed)}
    t0=ms
    rays.length=0
    if(!airQA.active?.flying||ms-last<135)return
    for(const y of [.64,.83,.94])for(const x of [.16,.38,.62,.84]){
     const dir=c.getPickRay(new C.Cartesian2(s.canvas.clientWidth*x,s.canvas.clientHeight*y)).direction
     rays.push({dir,px:Infinity})
    }
  })
  w.photo.tileVisible.addEventListener(t=>{
    if(!rays.length||w.overview?.rendering)return
    const u=t.boundingSphere
    V.subtract(u.center,c.positionWC,delta)
    const sq=V.magnitudeSquared(delta)
    for(const r of rays){
     const a=V.dot(delta,r.dir)
     if(a<=0||a>180000||sq-a*a>u.radius**2)continue
     const px=t.geometricError*innerHeight/(2*Math.tan(c.frustum.fovy*.5)*Math.max(1,a))
     r.px=Math.min(px,r.px)
    }
  })
  s.postRender.addEventListener(()=>{
   if(!rays.length)return
   const t=performance.now()
   const estimate=rays.map(r=>Math.round(r.px)||999).sort((a,b)=>a-b)
   const m=w.photo,T=m.statistics
   const row={stage,ms:Math.round(t-(targetStart||airQA.active.flying)),angle:Math.round(w.cam.a),alt:Math.round(w.last?.agl),tiles:T.selected,pending:T.numberOfPendingRequests,processing:T.numberOfTilesProcessing,mem:Math.round(m.totalMemoryUsageInBytes/1048576),fps:Math.round(count*10000/dt)/10,frames:count,dt:Math.round(dt),worst:Math.round(worst),median:estimate[6],p90:estimate[10],max:estimate.at(-1),overview:w.overview?.selected??0}
   rows.push(row);last=t;dt=count=worst=0
  })
  return {earth:get(s.canvas.getContext('webgl2')),plane:get(w.aircraft.renderer.getContext())}
 },variant)
 console.log(gpu)
 await page.waitForFunction(()=>airQA.active?.flying&&airQA.world.last?.progress>=1,null,{timeout:25000})
 const elapsed=()=>page.evaluate(()=>performance.now()-airQA.active.flying)
 const snap=async s=>{if(!variant.includes('noshot'))await page.screenshot({path:dir+name+'-'+s+'.png'})}
 await page.waitForFunction(()=>performance.now()-airQA.active.flying>7000)
 await snap('initial')
 for(const [label,angle] of [['right',94],['back',-52],['left',-167]]){
  await page.evaluate(([label,a])=>{window.stage=label;window.targetStart=performance.now();airQA.world.target.a=a},[label,angle])
  const until=ms=>page.waitForFunction(v=>performance.now()-window.targetStart>=v,ms)
  await until(435)
  await snap(label)
  await until(1500)
  await snap(label+'-later')
  await until(3200)
 }
 const out=await page.evaluate(()=>({rows,errors:airQA.world.failedTiles||0,sceneErrors:document.querySelector('#message')?.textContent,mm:airQA.world.overview?.stats,gl:[airQA.world.scene.canvas.getContext('webgl2').getError(),airQA.world.aircraft.renderer.getContext().getError()]}))
 const quant=(a,key,q)=>a.map(r=>r[key]).sort((a,b)=>a-b)[Math.floor(a.length*q)]
 const summary=[]
 for(const which of ['entry','right','back','left']){
  const rows=out.rows.filter(r=>r.stage===which&&(which!=='entry'||r.ms>2950))
  const s=rows.filter(r=>r.ms>300&&r.ms<1050)
  const sum=k=>rows.reduce((n,r)=>n+r[k],0)
  summary.push({which,fps:+(sum('frames')*1000/sum('dt')).toFixed(1),worst:Math.max(...rows.map(r=>r.worst)),early:quant(s,'median',.5),early90:quant(s,'p90',.5),steady:quant(rows.slice(-5),'median',.5),clear:rows.find(r=>r.ms>300&&r.p90<=12)?.ms,p90:quant(rows,'p90',.9),inset:quant(rows,'overview',.5),peakMem:Math.max(...rows.map(r=>r.mem))})
 }
 const totals={name,seconds:Math.round(await elapsed()/100)/10,count,MB:Math.round(bytes/1e6),httpErrors,errors:out.errors,issues,gl:out.gl,mm:out.mm,msg:out.sceneErrors?.split('?')[0].slice(0,80)}
 console.table(summary)
 console.log(totals)
 await fs.writeFile(dir+name+'.json',JSON.stringify({gpu,summary,totals,rows:out.rows},null,1))
 assert.deepEqual(issues,[])
 assert.deepEqual(out.gl,[0,0])
}finally{await browser.close()}
