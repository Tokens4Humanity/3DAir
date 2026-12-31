// Measure the real viewer from its first traversal. Keep only aggregate
// renderer and network data, never request URLs, content, or tile keys.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'

const [label='audit',city='hill',wait='42',mode='on',motion='paused']=process.argv.slice(2)
// ADVANCE=20 starts paused, waits for full coverage, then resumes the
// actual recording for 20 seconds. Keep startup and refinement separate.
const advance=Number(process.env.ADVANCE||0)
assert.ok(Number.isFinite(advance)&&advance>=0&&advance<=120&&(!advance||motion==='paused'))
const places={hill:'DAL988&t=180',ny:'RPA5753&t=132',ewr:'UAL441&t=348&bearing=0',jfk:'DAL2702&t=170&bearing=0',sfo:'UAL1558&t=73',phl:'BAW6RB&t=373',sac:'UAL1558&t=605',atl:'DAL1226&t=0'}
assert.ok(places[city]&&/^[a-z0-9_-]+$/i.test(label)&&['on','off','1'].includes(mode))
const out='.local/qa/radius/'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
 const page=await browser.newPage({viewport:{width:1512,height:875}})
 const errors=[],network={},requests=new Map(),types={},formats=new Map()
 page.on('pageerror',e=>errors.push(e.message.split('?')[0].slice(0,100)))
 const cdp=await page.context().newCDPSession(page)
 await cdp.send('Network.enable')
 cdp.on('Network.requestWillBeSent',({requestId,request})=>{
  if(request.method!=='GET')return
  const {hostname:h,pathname:p}=new URL(request.url)
  const group=h==='tile.googleapis.com'?'google3d':h==='server.arcgisonline.com'?'esri':
   h.endsWith('cesium.com')?(p.includes('.terrain')?'heights':'cesium'):h==='127.0.0.1'?'local':'other'
  const stats=network[group]??={requests:0,mb:0,failed:0,aborted:0}
  requests.set(requestId,stats);stats.requests++
 })
 cdp.on('Network.responseReceived',({requestId,response})=>{
  if(requests.get(requestId)!==network.google3d||!network.google3d)return
  const kind=response.mimeType.includes('json')?'trees':response.mimeType.includes('gltf')?'models':'other'
  formats.set(requestId,kind)
 })
 cdp.on('Network.loadingFinished',({requestId,encodedDataLength})=>{
  const stats=requests.get(requestId)
  if(stats)stats.mb+=encodedDataLength/1e6
  const kind=formats.get(requestId)
  if(kind){
   const bucket=types[kind]??={responses:0,mb:0}
   bucket.responses++;bucket.mb+=encodedDataLength/1e6
   formats.delete(requestId)
  }
  requests.delete(requestId)
 })
 cdp.on('Network.loadingFailed',({requestId,canceled})=>{
  const stats=requests.get(requestId)
  if(stats)stats[canceled?'aborted':'failed']++
  requests.delete(requestId)
 })
 await page.addInitScript(mode=>{
  performance.setResourceTimingBufferSize(50000)
  localStorage.setItem('3dair.overview',mode==='off'?'off':'on')
  document.addEventListener('load',event=>{
   if(event.target.tagName!=='SCRIPT'||!event.target.src.endsWith('/cesium/Cesium.js'))return
   const C=window.Cesium,T=C.Cesium3DTileset.prototype,original=T.updateForPass
   T.updateForPass=function(state,pass){
    T.updateForPass=original
    const w=airQA.world,p=this,o=w.overview,s=w.scene
    const current=new WeakMap(),records=[],samples=[]
    let departure
    let flight=0,last=0,changed=0,evicted=0,duplicate=0
    const seen=new WeakSet()
    p.tileLoad.addEventListener(t=>{
     changed=performance.now()
     if(!t.content?.trianglesLength)return
     if(seen.has(t))duplicate++
     seen.add(t)
     const r={error:t.geometricError,extent:t.boundingSphere.radius*2,
      bytes:t.content.geometryByteLength+t.content.texturesByteLength,
      triangles:t.content.trianglesLength,key:t.content.url,flight:false,globe:false}
     current.set(t,r);records.push(r)
    })
    p.tileUnload.addEventListener(t=>{
     if(current.delete(t))evicted++
    })
    p.tileVisible.addEventListener(t=>{
     const r=current.get(t)
     if(!r)return
     if(!r.flight&&!r.globe){
      for(let parent=t.parent;parent;parent=parent.parent){
       const ancestor=current.get(parent)
       if(ancestor)ancestor.supportsChild=true
      }
     }
     if(o.rendering)r.globe=true
     else{r.flight=true;flight++}
    })
    s.preRender.addEventListener(()=>{flight=0})
    s.postRender.addEventListener(()=>{
     const now=performance.now()
     if(!airQA.active?.flying||now-last<975)return
     last=now
     samples.push({ms:Math.round(now-airQA.active.flying),flight,globe:o.selected,
      loaded:records.length,duplicate,evicted,mb:Math.round(p.totalMemoryUsageInBytes/1048576),budget:p.cacheBytes/1048576,
      scale:w.globePressure.scale,complete:!!o.complete,draws:o.stats.draws,flightQueue:p._requestedTiles?.length,
      pending:p.statistics.numberOfPendingRequests+p.statistics.numberOfTilesProcessing})
    })
    window.settled=()=>airQA.active.progress===1&&(!o.active||o.complete)&&p.tilesLoaded&&performance.now()-changed>1300
    window.depart=ms=>{
     const a=airQA.active
     if(!a.paused||!settled()||a.duration-a.ms<=ms)throw Error('Replay unavailable or start position still loading')
     departure={at:a.ms,loaded:records.length,unselected:0,globeOnly:0}
     for(const r of records){
      if(r.flight)continue
      r.initial=r.globe?'globeOnly':'unselected'
      departure[r.initial]++
     }
     document.getElementById('pause').click()
    }
    window.summary=()=>{
     const timing=new Map(),groups={},errors={},sizes={}
     for(const e of performance.getEntriesByType('resource')){
      if(!e.name.startsWith('https://tile.googleapis.com/'))continue
      if(!timing.has(e.name))timing.set(e.name,[])
      timing.get(e.name).push(e.transferSize)
     }
     function mark(group,key,r){
      const m=group[key]??={count:0,matched:0,mb:0,MiB:0,triangles:0}
      m.count++;if(r.network!=null)m.matched++
      m.mb+=(r.network||0)/1e6;m.MiB+=r.bytes/1048576;m.triangles+=r.triangles
     }
     for(const r of records){
      r.network=timing.get(r.key)?.shift()
      mark(groups,'all',r)
      const kind=r.flight?(r.globe?'both':'flight'):r.globe?'globe':'neither'
      mark(groups,kind,r)
      if(kind==='neither'&&r.supportsChild)mark(groups,'unusedParents',r)
      const err=r.error===0?'terminal':r.error<1?'under1':r.error<5?'1to5':r.error<20?'5to20':'over20'
      mark(errors,err,r)
      const size=r.extent<100?'under100':r.extent<250?'100to250':r.extent<1000?'250to1000':'over1000'
      mark(sizes,size,r)
     }
     const travel=departure&&{...departure,ms:Math.round(airQA.active.ms-departure.at),
      newlyVisible:records.filter(r=>r.initial==='unselected'&&(r.flight||r.globe)).length,
      fromGlobe:records.filter(r=>r.initial==='globeOnly'&&r.flight).length}
     return {groups,errors,sizes,evicted,duplicate,samples,travel,settled:settled(),radius:Math.round(o.radius),
      elapsed:Math.round(performance.now()-airQA.active.flying),agl:Math.round(w.last.agl),alt:Math.round(w.last.alt),ground:w.last.ground,
      buildings:!!w.buildings?.show,terrain:s.globe.show,normals:w.terrain?.requestVertexNormals,labels:w.names.enabled,
      failed:w.failedTiles||0,gl:[s.canvas.getContext('webgl2').getError(),w.aircraft.renderer.getContext().getError()]}
    }
    return original.call(this,state,pass)
   }
  },true)
 },mode)
 const url='http://127.0.0.1:5183/?replay='+places[city]+'&sun=day&elevation=8&tiles=1'+(mode==='2'?'&globeRadius=2':'')+(motion==='paused'?'&pause=1':'')
 await page.goto(url,{waitUntil:'domcontentloaded'})
 await page.waitForFunction(()=>window.summary&&window.airQA?.active?.flying)
 await page.waitForFunction(([ms,moving])=>performance.now()-airQA.active.flying>=ms||(!moving&&settled()),[Number(wait)*1000,motion!=='paused'],{timeout:10000+Number(wait)*1000})
 let stages
 if(advance){
  const capture=async()=>{
   const {samples,...stats}=await page.evaluate(()=>summary())
   return {network:structuredClone(network.google3d),...stats,latest:samples.at(-1)}
  }
  const initial=await capture()
  assert.ok(initial.settled,'Increase the initial wait for this replay')
  const target=await page.evaluate(ms=>{
   const end=airQA.active.ms+ms
   depart(ms)
   return end
  },advance*1000)
  await page.waitForFunction(end=>{
   if(airQA.active.ms<end)return false
   document.getElementById('pause').click()
   return airQA.active.paused
  },target,{timeout:advance*1000+12000})
  const stop=await capture()
  stages={initial,stop}
  await page.screenshot({path:out+label+'-stop.png'})
  await page.waitForFunction(t=>performance.now()-airQA.active.flying>t+1700&&settled(),stop.elapsed,{timeout:35000})
 }
 await page.screenshot({path:out+label+'.png'})
 const {samples,...result}=await page.evaluate(()=>summary())
 await writeFile(out+label+'.json',JSON.stringify({label,city,mode,motion,network,types,stages,...result,samples,errorsSeen:errors},null,1))
 const fmt=(n,v)=>typeof v==='number'?Math.round(v*100)/100:v
 console.log(label,JSON.stringify(network,fmt),JSON.stringify(result,fmt))
 assert.deepEqual(errors,[])
 assert.equal(result.failed,0)
 assert.deepEqual(result.gl,[0,0])
 assert.ok(result.groups.all.count>0)
 if(advance)assert.ok(result.travel.ms>=advance*1000&&result.travel.ms<advance*1000+1000)
}finally{await browser.close()}
