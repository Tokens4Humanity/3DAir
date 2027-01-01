// Run from the project root against npm run dev. Use the same Chrome,
// viewport, flight and overhead radius on both revisions. Only aggregate
// timings, counts and visible screenshots are written to the QA directory.
import {chromium} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

const cameras={
 newark:'UAL441&t=348&elevation=8&bearing=0',
 city:'RPA5753&t=132&elevation=8&bearing=-52',
 mountain:'DAL1420&t=86&elevation=19&bearing=-48'
}
const verify=process.argv.includes('--verify')
const [place='newark',run='check']=process.argv.slice(2).filter(s=>s!=='--verify')
assert.ok(Object.hasOwn(cameras,place)&&/^[a-z0-9_-]+$/i.test(run))
const dir='.local/qa/render'
await mkdir(dir,{recursive:true})
const file=dir+'/'+place+'-'+run
const host=process.env.QA_HOST==='localhost'?'localhost':'127.0.0.1'
const url='http://'+host+':5183/?resolution=4k&replay='+cameras[place]+'&sun=day&weather=off&pause=1&tiles=1'
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=metal','--mute-audio']})
try{
 const page=await browser.newPage({viewport:{width:1536,height:864},deviceScaleFactor:1,reducedMotion:'no-preference'})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message.replace(/https?:\S+/g,'[url]').slice(0,160)))
 const cdp=await page.context().newCDPSession(page)
 await cdp.send('Network.enable')
 const pending=new Set()
 let bytes=0,requests=0,canceled=0
 cdp.on('Network.requestWillBeSent',({requestId,request})=>{
  const u=new URL(request.url)
  if(u.hostname!=='tile.googleapis.com'&&!u.hostname.endsWith('.cesium.com'))return
  pending.add(requestId)
  requests++
 })
 cdp.on('Network.loadingFinished',({requestId,encodedDataLength})=>{
  if(pending.delete(requestId))bytes+=encodedDataLength
 })
 cdp.on('Network.loadingFailed',({requestId})=>{if(pending.delete(requestId))canceled++})
 await page.addInitScript(()=>{
  const q=window.renderQA={phase:'entry',ground:0,air:0,frames:[],start:0,drawMs:0,visible:new WeakMap()}
  function reset(phase){
   Object.assign(q,{phase,ground:0,air:0,drawMs:0,start:performance.now(),frames:[],ready:null,quiet:null,last:null})
   q.visible=new WeakMap()
  }
  q.reset=reset
  addEventListener('click',e=>{
   if(e.target.closest?.('#tileTest'))reset(q.phase==='idle'?'turn':'return')
   if(e.target.closest?.('#pause'))reset('moving')
  },true)
  function check(t){
   requestAnimationFrame(check)
   const {active:a,world:w}=window.airQA??{}
   if(!w?.scene)return
   if(!q.bound){
    q.bound=true
    w.scene.postRender.addEventListener(()=>q.ground++)
    const draw=w.draw
    w.draw=function(...args){
     const now=performance.now()
     try{return draw.apply(this,args)}
     finally{q.drawMs+=performance.now()-now}
    }
    const render=w.aircraft.render
    w.aircraft.render=function(...args){q.air++;return render.apply(this,args)}
   }
   if(!w.photo)return
   if(!q.observing){
    q.observing=true
    w.photo.tileVisible.addEventListener(tile=>{
     if(!w.overview.rendering&&!q.visible.has(tile))q.visible.set(tile,performance.now()-q.start)
    })
   }
   if(!a?.flying||!w.last)return
   if(!q.first)q.first=t
   if(a.progress<1)return
   if(!q.end)q.end=t
   if(q.last)q.frames.push(t-q.last)
   q.last=t
   const stats=w.photo.statistics
   const close=Math.abs(((w.target.a-w.cam.a+540)%360)-180)<.05
   const quiet=close&&w.photo.tilesLoaded&&!stats.numberOfPendingRequests&&!stats.numberOfTilesProcessing&&w.overview.active&&!w.overview.needed
   if(!quiet)q.quiet=null
   else q.quiet??=t
   if(!q.ready&&q.quiet&&t-q.quiet>=500)q.ready=q.quiet
  }
  requestAnimationFrame(check)
 })
 await page.goto(url,{waitUntil:'domcontentloaded'})
 const settled=()=>page.waitForFunction(()=>renderQA.ready,null,{timeout:75000})
 await settled()
 const setup=await page.evaluate(()=>{
  const w=airQA.world,s=w.scene,gl=s.canvas.getContext('webgl2')
  const dbg=gl.getExtension('WEBGL_debug_renderer_info')
  const v=s._view,oit=v.oit
  const extraBytes=[oit?._accumulationTexture,oit?._revealageTexture,...v.pickDepths.map(p=>p._framebuffer.getColorTexture())]
   .reduce((n,t)=>n+(t?.sizeInBytes||0),0)
  return {mode:w.mode,radius:w.overview.radiusScale,extraBytes,graphics:dbg?gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL):'WebGL2',
   ground:[s.canvas.width,s.canvas.height],aircraft:[w.aircraft.canvas.width,w.aircraft.canvas.height],
   open:Math.round(renderQA.first),atAircraft:Math.round(renderQA.end)}
 })
 console.log(place,run,setup)
 assert.equal(setup.mode,'photo')
 assert.equal(setup.radius,1)
 for(const size of [setup.ground,setup.aircraft])assert.deepEqual(size,[3840,2160])
 if(verify)assert.equal(setup.extraBytes,0,'Unused 4K textures were allocated')
 const phases={}
 let previous={bytes:0,requests:0,canceled:0}
 const measure=async phase=>{
  const s=await page.evaluate(()=>{
   const w=airQA.world,q=renderQA
   const pct=(values,p)=>values.length?+values.sort((a,b)=>a-b)[Math.floor((values.length-1)*p)].toFixed(1):null
   // First selection of each tile present in the final flight view. A
   // proxy for refinement, separate from the whole scene going quiet.
   const seen=w.photo._selectedTiles.map(t=>q.visible.get(t)).filter(Number.isFinite)
   return {phase:q.phase,elapsed:Math.round(performance.now()-q.start),atRest:q.ready&&q.phase!=='moving'?Math.max(0,Math.round(q.ready-q.start)):null,
    visible95:['idle','moving'].includes(q.phase)?null:pct(seen,.95),flightTiles:w.photo.statistics.selected,globeTiles:w.overview.selected,view:+w.cam.a.toFixed(2),
    ground:q.ground,air:q.air,drawMs:Math.round(q.drawMs),samples:q.frames.length,median:pct(q.frames,.5),p95:pct(q.frames,.95),
    errors:[w.scene.canvas.getContext('webgl2').getError(),w.aircraft.renderer.getContext().getError(),w.failedTiles??0,w.overview.failed?1:0]}
  })
  assert.equal(phase,s.phase)
  assert.deepEqual(s.errors,[0,0,0,0])
  phases[phase]={...s,mb:+((bytes-previous.bytes)/1e6).toFixed(2),requests:requests-previous.requests,canceled:canceled-previous.canceled}
  previous={bytes,requests,canceled}
  console.log(phase,JSON.stringify(phases[phase]))
  await writeFile(file+'.json',JSON.stringify({place,run,setup,phases,errors},null,1))
 }
 const shot=n=>page.screenshot({path:file+'-'+n+'.png'})
 await page.waitForTimeout(1400)
 await measure('entry')
 if(verify)await page.waitForFunction(()=>airQA.world.scene.requestRenderMode,null,{timeout:15000})
 const before=await shot('entry')
 await page.evaluate(()=>renderQA.reset('idle'))
 await page.waitForTimeout(4000)
 await measure('idle')
 const after=await shot('idle')
 if(verify){
  assert.equal(phases.idle.ground,0,'The settled ground was redrawn')
  assert.equal(phases.idle.air,0,'The paused exterior was redrawn')
  assert.ok(before.equals(after),'The paused screenshot changed')
 }
 for(const phase of ['turn','return']){
  await page.click('#tileTest')
  await settled()
  await page.waitForTimeout(1200)
  await measure(phase)
  await shot(phase)
 }
 if(verify)for(const p of [phases.turn,phases.return]){
  assert.ok(p.ground>0&&p.air>0&&p.flightTiles>0&&p.globeTiles>0,'Both views must wake when the user turns')
 }
 assert.ok(Math.abs((phases.turn.view-phases.entry.view)-180)<.1)
 assert.ok(Math.abs(phases.return.view-phases.entry.view)<.1)
 await page.locator('#pause').click()
 await page.waitForTimeout(8000)
 await measure('moving')
 await shot('moving')
 assert.ok(phases.moving.ground>30&&phases.moving.air>30)
 assert.deepEqual(errors,[])
}finally{await browser.close()}
