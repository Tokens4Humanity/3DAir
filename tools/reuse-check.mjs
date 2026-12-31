// Follow a recorded aircraft, turn away from the initial view, and measure
// the terrain tiles actually drawn, by Cesium object identity. Store only
// aggregate counts. No tile contents, location keys or tile URLs are saved.
import {chromium} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const [name='start',city='ny',state='on',wait='10',pause='moving',target='128',size='1512x875']=process.argv.slice(2)
const cases={
 ny:'RPA5753&t=132&sun=day&bearing=-52&elevation=8',
 ewr:'UAL441&t=348&bearing=0&elevation=8&sun=day',
 phl:'BAW6RB&t=373&sun=day',
 sfo:'UAL1558&t=73&sun=day',
 jfk:'DAL2702&t=170&sun=day',
 hill:'DAL988&t=180&sun=day'
}
assert.ok(cases[city]&&/^[a-z0-9_-]+$/i.test(name))
const [width,height]=size.split('x').map(Number)
const dir='.local/qa/reuse/'
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
const issues=[]
try{
 const page=await browser.newPage({viewport:{width,height}})
 page.on('pageerror',err=>issues.push(err.message.split('?')[0].slice(0,128)))
 page.on('console',e=>{if(/rendering interrupted|Flight scene failed|Shader Error|GL_INVALID|overhead view unavailable/i.test(e.text()))issues.push(e.text().split('?')[0].slice(0,130))})
 const net=await page.context().newCDPSession(page)
 await net.send('Network.enable')
 const inflight=new Set()
 let bytes=0,req=0,failed=0
 net.on('Network.responseReceived',({requestId,response})=>{
  if(new URL(response.url).hostname!=='tile.googleapis.com')return
  inflight.add(requestId);req++
  if(response.status>=400)failed++
 })
 net.on('Network.loadingFinished',({requestId,encodedDataLength})=>{
  if(inflight.delete(requestId))bytes+=encodedDataLength
 })
 net.on('Network.loadingFailed',({requestId})=>inflight.delete(requestId))
 await page.addInitScript(s=>localStorage.setItem('3dair.overview',s),state)
 await page.goto('http://127.0.0.1:5183/?replay='+cases[city]+(pause==='paused'?'&pause=1':''),{waitUntil:'domcontentloaded'})
 await page.waitForFunction(()=>window.airQA?.world?.photo&&window.airQA.world.overview,null,{timeout:25000})
 await page.evaluate(()=>{
  const {world:w}=airQA,s=w.scene,C=w.C,p=w.photo,o=w.overview,V=C.Cartesian3,c=s.camera
  const info=new WeakMap()
  const fresh=()=>({loaded:performance.now(),main:Infinity,map:Infinity})
  p.tileLoad.addEventListener(t=>info.set(t,fresh()))
  p.tileUnload.addEventListener(t=>info.delete(t))
  const begin=()=>({count:0,main:0,map:0,other:0,new:0,parentMap:0})
  const normal=new V(),delta=new V()
  let started=Infinity,now,last=0,prev=0,sum=0,frames=0,worst=0,rays=[],all,near,draw=false
  window.readings=[]
  window.turnTo=a=>{started=performance.now();last=started-130;window.turnAt=started;w.target.a=a;sum=frames=worst=0}
  const inc=(set,source,parentMap)=>{
   set.count++;set[source]++;if(parentMap)set.parentMap++
  }
  s.preRender.addEventListener(()=>{
   now=performance.now()
   if(prev){sum+=now-prev;frames++;worst=Math.max(worst,now-prev)}
   prev=now
   draw=airQA.active?.flying&&now-last>106
   if(!draw)return
   near=begin();all=begin()
   C.Ellipsoid.WGS84.geodeticSurfaceNormal(c.positionWC,normal)
   rays=[]
   for(const y of [.64,.83,.94])for(const x of [.16,.38,.62,.84]){
    const ray=c.getPickRay(new C.Cartesian2(innerWidth*x,innerHeight*y))
    rays.push({dir:ray.direction,err:Infinity,source:'none'})
   }
  })
  p.tileVisible.addEventListener(t=>{
   let v=info.get(t)
   if(!v){v=fresh();info.set(t,v)}
   if(o.rendering){if(v.map===Infinity)v.map=now;return}
   if(v.main===Infinity)v.main=now
   if(!draw)return
   const source=v.loaded>=started?'new':v.main<started?'main':v.map<started?'map':'other'
   let parentMap=false
   if(source==='new')for(let a=t.parent;a;a=a.parent){
    const pv=info.get(a)
    if(pv?.map<started&&pv.main>=started){parentMap=true;break}
   }
   inc(all,source,parentMap)
   const sphere=t.boundingSphere
   V.subtract(sphere.center,c.positionWC,delta)
   const mag2=V.magnitudeSquared(delta),alt=V.dot(delta,normal)
   const ground=Math.sqrt(Math.max(0,mag2-alt*alt))
   const range=Math.max(775,(w.last?.agl||0)*5.125+340)
   if(ground<=range)inc(near,source,parentMap)
   const error=t.geometricError*innerHeight/(2*Math.tan(c.frustum.fovy*.5))
   for(const r of rays){
    const d=V.dot(delta,r.dir)
    if(d<=0||d>180000||mag2-d*d>sphere.radius*sphere.radius)continue
    const px=error/d
    if(px<r.err){r.err=px;r.source=source}
   }
  })
  s.postRender.addEventListener(()=>{
   if(!draw)return
   const metrics=p.statistics,angle=Math.round(w.cam.a)
   const errors=rays.map(r=>Math.min(999,Math.round(r.err))).sort((a,b)=>a-b)
   const selected=o.selected
   const pre=started===Infinity
   const ms=Math.round(now-(pre?airQA.active.flying:started))
   readings.push({pre,ms,angle,agl:Math.round(w.last?.agl||0),selected,
    width:Math.round(o.extent),frames,dt:Math.round(sum),worst:Math.round(worst),
    pending:metrics.numberOfPendingRequests,processing:metrics.numberOfTilesProcessing,
    memory:Math.round(p.totalMemoryUsageInBytes/1048576),loaded:p.tilesLoaded,
    sse:+p.memoryAdjustedScreenSpaceError.toFixed(2),all,near,p50:errors[6],p90:errors[10],fromMap:rays.filter(r=>r.source==='map').length})
   last=now;sum=frames=worst=0
  })
 })
 const ready=async ms=>page.waitForFunction(t=>airQA.active?.flying&&performance.now()-airQA.active.flying>=t,ms,{timeout:50000})
 await ready(+wait*1000)
 const shot=async label=>{if(!process.env.NO_SHOTS)await page.screenshot({path:dir+name+'-'+label+'.png'})}
 await shot('before')
 const base={MB:Math.round(bytes/1e6),req}
 await page.evaluate(a=>window.turnTo(a),Number(target))
 const until=ms=>page.waitForFunction(t=>performance.now()-window.turnAt>=t,ms)
 await until(335)
 await shot('first')
 await until(1230)
 await shot('refine')
 await until(3850)
 await shot('after')
 const data=await page.evaluate(()=>({rows:window.readings,errors:airQA.world.failedTiles||0,mm:airQA.world.overview.stats,turn:airQA.world.overview.reuse?.last,gl:[airQA.world.scene.canvas.getContext('webgl2').getError(),airQA.world.aircraft.renderer.getContext().getError()]}))
 const rows=data.rows.filter(r=>!r.pre),pre=data.rows.filter(r=>r.pre&&r.ms>3000)
 const fps=rows=>+(1000*rows.reduce((s,r)=>s+r.frames,0)/rows.reduce((s,r)=>s+r.dt,0)).toFixed(1)
 const pick=ms=>rows.find(r=>r.ms>=ms)||rows.at(-1)
 const summary={city,state,wait:+wait,pause,size,base,MB:Math.round(bytes/1e6)-base.MB,req:req-base.req,failed,preFPS:fps(pre),fps:fps(rows),earlyFPS:fps(rows.filter(r=>r.ms<1100)),
  peakMem:Math.max(...data.rows.map(r=>r.memory)),startAGL:pre.at(-1)?.agl,selected:pre.at(-1)?.selected,
  time:rows.find(r=>r.ms>=300&&r.p90<=12)?.ms,draws:data.mm.draws}
 console.log(name,summary)
 console.log('ms p90 mapRays | near total/main/map/other/new/parentMap | full total/main/map/other/new/parentMap')
 for(const t of [275,475,1050,1820,3550]){
  const r=pick(t)
  console.log(r.ms,r.p90,r.fromMap,Object.values(r.near).join('/'),Object.values(r.all).join('/'))
 }
 await writeFile(dir+name+'.json',JSON.stringify({summary,...data,issues},null,1))
 assert.deepEqual(issues,[])
 assert.deepEqual(data.gl,[0,0])
 assert.equal(data.errors,0)
 assert.equal(summary.selected>0,state!=='off')
}finally{await browser.close()}
