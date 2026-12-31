import {chromium} from 'playwright'
const [name='orbit',target='DAL2702&t=170',batch='18',skip='off']=process.argv.slice(2)
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=metal']})
const page=await browser.newPage({viewport:{width:1540,height:906},reducedMotion:'reduce'})
page.on('pageerror',err=>console.log(err.message.split('?')[0].slice(0,200)))
page.on('console',e=>{if(e.type()==='error')console.log(e.text().split('?')[0].slice(0,150))})
let requests=0,total=0
page.on('response',r=>{if(new URL(r.url()).hostname.includes('tile.googleapis')){requests++;total+=+r.headers()['content-length']||0}})
try{
 await page.goto('http://127.0.0.1:5183/?replay='+target+'&pause=1&sun=day',{waitUntil:'domcontentloaded'})
 await page.waitForFunction(()=>window.airQA?.world.photo,null,{timeout:17000})
 console.log(await page.evaluate(({batch,skip})=>{
  let w=window.airQA.world
  const C=w.C,s=w.scene,c=s.camera,sched=C.RequestScheduler
  const before=sched.requestsByServer['tile.googleapis.com:443']??sched.maximumRequestsPerServer
  sched.requestsByServer['tile.googleapis.com:443']=+batch
  const p=w.photo
  if(skip==='on')Object.assign(p,{skipLevelOfDetail:true,skipLevels:1,baseScreenSpaceError:128,skipScreenSpaceErrorFactor:8})
  window.quality=[];let last=0
  let rays=[]
  s.preRender.addEventListener(()=>{
   rays=[]
   for(const v of [.55,.72,.90])for(const u of [.22,.5,.78]){
    rays.push({dir:c.getPickRay(new C.Cartesian2(s.canvas.clientWidth*u,s.canvas.clientHeight*v)).direction,px:Infinity,err:Infinity})
   }
  })
  w.photo.tileVisible.addEventListener(t=>{
   if(w.overview?.rendering)return
   const u=t.boundingSphere
   const offset=C.Cartesian3.subtract(u.center,c.positionWC,new C.Cartesian3())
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
   if(t-last>240){
    last=t
    window.quality.push([Math.round(t-(window.originT||0)),w.photo.statistics?.selected,w.photo.tilesLoaded,Math.round(w.entrance?.best||0),...rays.map(r=>Math.round(r.px)||'-')])
   }
  })
  return {before,batch,skip}
 },{batch,skip}))
 await page.waitForFunction(()=>window.airQA.active?.flying,null,{timeout:25000})
 await page.waitForFunction(()=>window.airQA.world.photo?.tilesLoaded,null,{timeout:17000}).catch(()=>{})
 console.log('ready',requests,Math.round(total/1e6),await page.evaluate(()=>Math.round(performance.now())))
 await page.evaluate(()=>{window.originT=performance.now();window.quality=[];window.airQA.world.pose('tail')})
 for(let [i,ms] of [900,1300,2200,3100].entries()){
  await page.waitForTimeout(ms)
  await page.screenshot({path:'.local/qa/'+name+'-'+i+'.png'})
  console.log('shot',i,requests,Math.round(total/1e6),await page.evaluate(()=>Math.round(performance.now()-window.originT)))
 }
 console.log((await page.evaluate(()=>window.quality)).map(a=>a.join(' ')).join('\n'))
}finally{await browser.close()}
