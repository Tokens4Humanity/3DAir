import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
const [name='entry',target='DAL2702&t=170&pause=1&sun=day',motion='on',size='1540x906',run='entry']=process.argv.slice(2)
const approach=run==='descent'
if(!/^\d{3,4}x\d{3,4}$/.test(size)||!/^[a-zA-Z0-9_-]+$/.test(name))throw Error('Use a filename stem and a window size such as 3840x2160.')
const [width,height]=size.split('x').map(Number)
await mkdir('.local/qa',{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=metal']})
const page=await browser.newPage({viewport:{width,height},reducedMotion:motion==='on'?'no-preference':'reduce'})
page.on('pageerror',err=>console.log(err.message.split('?')[0].slice(0,200)))
page.on('console',e=>{if(e.type()==='error')console.log(e.text().split('?')[0].slice(0,130))})
// Count encoded bytes, including chunked transfers. Never persist URLs,
// request headers, returned scenery or tokens in the benchmark log.
const net=await page.context().newCDPSession(page)
await net.send('Network.enable')
const pending=new Map(),stats={}
const start=Date.now()
net.on('Network.responseReceived',({requestId,response})=>{
 const host=new URL(response.url).hostname
 if(!['api.cesium.com','assets.ion.cesium.com','tile.googleapis.com'].includes(host))return
 const item=stats[host]??={responses:0,httpErrors:0,mb:0,firstMs:Date.now()-start,lastMs:null}
 item.responses++
 if(response.status>=400)item.httpErrors++
 pending.set(requestId,item)
})
net.on('Network.loadingFinished',({requestId,encodedDataLength})=>{
 const item=pending.get(requestId)
 if(item){item.mb+=encodedDataLength/1e6;item.lastMs=Date.now()-start}
 pending.delete(requestId)
})
net.on('Network.loadingFailed',({requestId})=>pending.delete(requestId))
try{
 if(run==='near'||run==='baseline'){
  // Keep the network environment identical for a paired comparison.
  // Disable just the transient emphasis inside the baseline test tab.
  await page.route('**/src/streaming.js*',async request=>{
   const response=await request.fetch()
   const text=await response.text()
   if(!text.includes('const foreground='))throw Error('Missing low approach transition')
   const body=run==='baseline'?text.replace('const foreground=','const foreground=0*'):text
   return request.fulfill({response,body})
  })
 }
 await page.goto('http://127.0.0.1:5183/?resolution='+(height>=1700?'4k':'1080p')+'&replay='+target,{waitUntil:'domcontentloaded'})
 await page.waitForFunction(()=>window.airQA?.world.photo,null,{timeout:17000})
 await page.evaluate(approach=>{
  let w=window.airQA.world
  window.quality=[];let last=0,frames=0
  const C=w.C,s=w.scene,c=s.camera
  const scratch=new C.Cartesian3()
  window.times={arrived:null,settled:null}
  window.nearbyLoads=0
  w.photo.tileLoad.addEventListener(tile=>{
   const start=window.airQA.active?.flying
   if(start&&performance.now()-start>2900)return
   const b=tile.boundingSphere
   if(b&&tile.content?.trianglesLength>0&&Math.round(b.radius)<2000&&
    Math.round(C.Cartesian3.distance(b.center,c.positionWC))<500)window.nearbyLoads++
  })
  let rays=[]
  s.preRender.addEventListener(()=>{
   rays=[]
   if(approach&&performance.now()-last<950)return
   for(const v of [.55,.72,.9])for(const u of [.22,.5,.78]){
    rays.push({dir:c.getPickRay(new C.Cartesian2(s.canvas.clientWidth*u,s.canvas.clientHeight*v)).direction,px:Infinity,err:Infinity})
   }
  })
  w.photo.tileVisible.addEventListener(t=>{
   if(!rays.length||w.overview?.rendering)return
   const u=t.boundingSphere
   const offset=C.Cartesian3.subtract(u.center,c.positionWC,scratch)
   const dist=C.Cartesian3.magnitudeSquared(offset)
   for(const r of rays){
    const a=C.Cartesian3.dot(offset,r.dir)
    if(a<0||a>180000||dist-a*a>u.radius**2)continue
    const px=t.geometricError*innerHeight/(2*Math.tan(c.frustum.fovy*.5)*Math.max(1,a))
    if(px<r.px){r.px=px;r.err=t.geometricError}
   }
  })
  s.postRender.addEventListener(()=>{
   let t=performance.now()
   frames++
   if(window.airQA.active?.flying&&w.last?.progress===1){
    window.times.arrived??=Math.round(t)
    if(w.photo.tilesLoaded)window.times.settled??=Math.round(t)
   }
   if(rays.length&&t-last>290){
    const fps=1000*frames/(t-last)
    frames=0
    last=t
    window.quality.push([Math.round(t),Math.round((w.last?.progress||0)*100),Math.round(window.airQA.active?.flying||0),w.photo.statistics?.selected,w.photo.tilesLoaded,Math.round(w.entrance?.best||0),...rays.map(r=>Math.round(r.px)||'-'),Math.round(w.last?.agl),fps.toFixed(1),Math.round(w.photo.totalMemoryUsageInBytes/1048576),w.photo.memoryAdjustedScreenSpaceError.toFixed(2)])
   }
  })
 },approach)
 await page.waitForFunction(()=>window.airQA.active?.flying,null,{timeout:25000})
 const short=run==='near'||run==='baseline'
 const shots=short?[2900,5100,9500]:approach?[2900,6200,11400,18700,26000,33700,42300,50000,56500]:height>=1700?[1290,2910,6850,12500,21600]:[380,985,1570,2240,2860,3610,4420,5580,7190]
 for(let [i,ms] of shots.entries()){
  await page.waitForFunction(t=>performance.now()-window.airQA.active.flying>=t,ms)
  console.log('shot',i,stats['tile.googleapis.com']?.responses,await page.evaluate(()=>[Math.round(performance.now()),window.airQA.world.last.progress]))
  await page.screenshot({path:'.local/qa/'+name+'-'+i+'.png'})
 }
 await page.waitForFunction(t=>performance.now()-window.airQA.active.flying>=t,short?9600:height>=1700?24900:8200)
 console.log('times (ms)',await page.evaluate(()=>{
  const {active,world}=window.airQA
  return {start3D:Math.round(active.flying),...window.times,nearbyLoads:window.nearbyLoads,
   afterArrival:window.times.settled==null?null:window.times.settled-window.times.arrived,
   rendered:[world.scene.drawingBufferWidth,world.scene.drawingBufferHeight],
   terrainMiB:Math.round(world.photo.totalMemoryUsageInBytes/1048576),failed:world.failedTiles||0}
 }))
 for(const [host,o] of Object.entries(stats))console.log(host,{...o,mb:+o.mb.toFixed(1)})
 console.log('ms % start3D selected loaded finestGeometricError approximateGroundErrorsPx[9] heightMetres fps memoryMiB memoryAdjustedError')
 console.log((await page.evaluate(()=>window.quality)).map(a=>a.join(' ')).join('\n'))
}finally{await browser.close()}
