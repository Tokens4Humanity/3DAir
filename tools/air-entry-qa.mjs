// Run with the local Vite server. Aircraft
// reports are deterministic test fixtures, including an in-flight turn
// across the camera's antipode. The renderer and its imagery are real.
import {flightBrowser,local,qaFolder} from './flight-browser.mjs'
import {mkdir} from 'node:fs/promises'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const jetBlue=process.argv.includes('--jetblue')
const editing=process.argv.includes('--edit')
const directory=qaFolder+'/'+(jetBlue?'jb-entry':'air-entry')+(editing?'-edit':'')
await mkdir(directory,{recursive:true})
const report={id:'AA44D0',reg:'N76065',type:'B764',call:'UAL885',lat:40.81,lon:-74.0306,
 baro:22000,geo:22079,track:51,heading:51,gs:465,rate:0,turn:0,roll:0,category:'A5'}
if(jetBlue)Object.assign(report,{id:'A97310',reg:'N708JB',type:'A320',call:'JBU1245',baro:3650,geo:3735,gs:173,category:'A3'})
const browser=await flightBrowser(editing||undefined)
let server
try{
 // Dispatch a simulated file save only inside a dedicated IPv6 dev server.
 // No source files are rewritten, and the regular IPv4 viewer stays open.
 const port=Number(process.env.EDIT_PORT||5185)
 const base=editing?'http://localhost:'+port+'/':local
 if(editing){
  const {createServer}=await import('vite')
  server=await createServer({cacheDir:'.local/qa/entry-cache',server:{host:'::1',port,strictPort:true},logLevel:'error'})
  await server.listen()
 }
 const page=await browser.newPage({viewport:{width:1360,height:840}})
 const issues=[],losses=[],posts=[]
 let documents=0,heldEdits=0
 const start=Date.now()
 const trace=(...info)=>console.log(Date.now()-start+'ms',...info)
 page.setDefaultTimeout(28000)
 page.on('pageerror',e=>issues.push(e.message.split('?')[0]))
 page.on('request',req=>{
  if(req.isNavigationRequest()&&req.frame()===page.mainFrame()){
   documents++
   trace('main document',documents,new URL(req.url()).pathname)
  }
 })
 page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
  if(typeof payload!=='string')return
  let event
  try{event=JSON.parse(payload)}catch{return}
  if(event?.event==='3dair:source-updated')heldEdits++
  if(event?.type==='full-reload'||event?.type==='update')trace('Vite',event.type,event.path??event.updates?.[0]?.path)
 }))
 page.on('domcontentloaded',()=>page.evaluate(()=>performance.getEntriesByType('navigation')[0]?.type).then(type=>trace('navigation',type)).catch(()=>{}))
 page.on('console',m=>{if(/Flight scene failed|rendering interrupted|GL_INVALID|overhead view unavailable/i.test(m.text()))issues.push(m.text().split('?')[0])})
 await page.exposeFunction('reportLoss',kind=>losses.push(kind))
 await page.addInitScript(()=>{
  for(const name of ['webglcontextlost','webglcontextrestored'])document.addEventListener(name,()=>window.reportLoss(name),true)
  window.samples=[]
  let previous
  function frame(){
   const a=window.airQA?.active,w=window.airQA?.world
   if(a?.flying&&w?.last){
    const sample={t:a.flying,p:w.last.progress,d:w.last.distance,b:Math.atan2(-w.camera.position.x,w.camera.position.z)*180/Math.PI}
    if(!previous||previous.t!==sample.t||previous.p<1)window.samples.push(sample)
    previous=sample
   }
   requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
 })
 await page.route('**/api/**',route=>{
  const req=route.request(),name=new URL(req.url()).pathname
  if(name==='/api/traffic'||name==='/api/find')return route.fulfill({json:{flights:[{...report,at:Date.now()-400}],now:Date.now()}})
  if(name==='/api/model-requests'&&req.method()==='POST')posts.push(req.postDataJSON())
  if(['/api/details','/api/model-requests','/api/trace','/api/stations'].includes(name))return route.fulfill({json:{entries:[],points:[],ok:true}})
  return route.continue()
 })
 const clickFlight=async()=>{
  await page.waitForFunction(()=>window.airQA?.atlas.visible().length===1&&!airQA.active)
  const {x,y}=await page.evaluate(()=>{const {x,y}=airQA.atlas.visible()[0];return{x,y}})
  trace('click',report.call)
  await page.mouse.click(x,y)
  await page.waitForFunction(()=>window.airQA?.active?.flying)
 }
 const back=async()=>{
  await page.locator('#back').click()
  await page.waitForFunction(()=>!window.airQA.active&&!document.querySelector('#viewer').classList.contains('travel'))
  await page.evaluate(()=>{window.samples=[]})
 }
 const verify=async(name,minimal,docs)=>{
  await page.waitForFunction(()=>window.samples?.at(-1)?.p===1)
  await page.waitForTimeout(330)
  const {samples,painted,lettered,flight,id,followed}=await page.evaluate(()=>{
   const {world,active}=airQA
   return {samples:window.samples,painted:world.aircraft.painted,lettered:world.aircraft.lettered,
    flight:active.track.current.reg,id:active.id.paint,followed:document.querySelector('#viewer').classList.contains('follow')}
  })
  assert.ok(painted&&lettered&&followed&&id===report.call.slice(0,3)&&flight===report.reg,name+' livery / entry')
  assert.equal(documents,docs,name+' unexpected page reload')
  assert.equal(new Set(samples.map(x=>x.t)).size,1,name+' more than one entry')
  assert.equal(samples[0].p===1,minimal,name+' initial progress')
  if(!minimal)assert.ok(samples.length>=40&&samples[0].p<.1,name+' descent')
  let maxTurn=0
  for(let i=1;i<samples.length;i++){
   const prev=samples[i-1],s=samples[i]
   assert.ok(s.p>=prev.p&&s.p-prev.p<=.025&&s.d<=prev.d+.01,name+' camera moved back or skipped')
   maxTurn=Math.max(maxTurn,Math.abs((s.b-prev.b+540)%360-180))
  }
  assert.ok(maxTurn<20,name+' camera whip '+maxTurn)
  console.log(name, samples.length,'frames, peak turn',maxTurn.toFixed(2),'degrees')
  await page.screenshot({path:directory+'/'+name+'.png'})
 }
 let idle,idleDocuments=0
 const save=()=>server.watcher.emit('change',resolve('src/lettering.js'))
 if(editing){
  idle=await browser.newPage()
  idle.on('request',req=>{if(req.isNavigationRequest()&&req.frame()===idle.mainFrame())idleDocuments++})
  await idle.goto(base+'requests.html')
 }
 await page.goto(base,{waitUntil:'domcontentloaded'})
 await clickFlight()
 report.track=report.heading=55
 await page.evaluate(()=>{
  const a=airQA.active
  a.track.update({...a.track.sample(),track:55,heading:55,at:Date.now()})
 })
 if(editing){
  await page.waitForFunction(()=>airQA.active.progress>.17)
  save()
 }
 await verify('turn',false,1)
 if(editing){
  assert.equal(heldEdits,1,'active flight did not see the save')
  assert.equal(idleDocuments,2,'idle tab should reload once')
  await idle.close()
 }
 await page.locator('#layers').click()
 await page.locator('#paint').uncheck()
 await page.waitForFunction(()=>!airQA.world.aircraft.painted)
 await page.locator('#paint').check()
 await page.waitForFunction(()=>airQA.world.aircraft.painted)
 await page.locator('#layers').click()
 await page.reload({waitUntil:'domcontentloaded'})
 await verify('restored',true,2)
 await back()
 await clickFlight()
 await verify('reentered',false,2)
 await back()
 await page.emulateMedia({reducedMotion:'reduce'})
 await clickFlight()
 await verify('reduced',true,2)
 await back()
 if(editing){
  await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded'}),Promise.resolve().then(save)])
  await page.waitForFunction(()=>window.airQA?.atlas.visible().length===1&&!airQA.active)
  assert.equal(documents,3,'refresh should resume after leaving Air mode')
  await page.close()
  await new Promise(resolve=>setTimeout(resolve,150))
  assert.equal(server.ws.clients.size,0)
  save()
  await new Promise(resolve=>setTimeout(resolve,250))
  // Vite normally buffers full reloads for the next new client.
  const fresh=await browser.newPage()
  let firstLoads=0
  fresh.on('request',req=>{if(req.isNavigationRequest()&&req.frame()===fresh.mainFrame())firstLoads++})
  await fresh.goto(base+'requests.html',{waitUntil:'domcontentloaded'})
  await fresh.waitForTimeout(500)
  assert.equal(firstLoads,1,'a fresh client should not inherit an older reload')
  await fresh.close()
  console.log('Active, idle, map and first-open source edits passed')
 }
 assert.deepEqual(posts,[],'an installed kit should not create a request')
 assert.deepEqual(losses,[])
 assert.deepEqual(issues,[])
 console.log('Air transitions, livery, reload and reentry checks passed')
}finally{await browser.close();await server?.close()}
