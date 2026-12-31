import {chromium} from 'playwright'
import fs from 'node:fs/promises'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--ignore-gpu-blocklist','--use-angle=metal']})
const page=await browser.newPage({viewport:{width:980,height:420}})
page.on('pageerror',e=>console.log(e.message.slice(0,200)))
page.on('console',m=>{if(['warning','error'].includes(m.type()))console.log(m.text().slice(0,190))})
try{
 await page.goto('http://127.0.0.1:5183/tests/inspect.html')
 await page.waitForFunction(()=>window.hd)
 for(const [key,call,y,z,d] of [
  ['a21n-delta','dal2702',4.98,33.9,10],
  ['a21n-delta','dal2702',11.22,40.31,7],
  ['a35k-baw-rb','baw6rb',5.38,56.35,14],
  ['b77w-united','ual1558',4.95,55.15,10.5]]){
  const flight=JSON.parse(await fs.readFile('public/data/'+call+'.json')).points[0]
  for(const s of [-1,1]){
   const info=await page.evaluate(async({key,flight,y,z,d,s})=>{
    const a=window.inspectAircraft,meta=window.hd.aircraft[key]
    if(s===-1)await a.load(flight,{key,detail:meta,paint:meta.op})
    a.resize(innerWidth,innerHeight,1)
    const p=a.body.position.clone()
    p.y+=y;p.z+=z
    a.camera.position.copy(p);a.camera.position.x+=s*d;a.camera.lookAt(p)
    a.camera.fov=17;a.camera.updateProjectionMatrix()
    a.renderer.render(a.scene,a.camera)
    return {lettered:a.lettered,parts:a.rig.decals.length}
   },{key,flight,y,z,d,s})
   console.log(key,flight.reg,s,info)
   assert(info.lettered)
   await page.screenshot({path:'.local/qa/'+call+'-'+z+'-'+s+'.png'})
  }
 }
 // Watch only the known test numbers on the paint canvas. A clean kit with
 // no acceptable number must not claim that a registration was printed.
 await page.setViewportSize({width:1320,height:794})
 await page.addInitScript(()=>{
  const proto=CanvasRenderingContext2D.prototype,draw=proto.fillText
  window.printed=[]
  proto.fillText=function(text,x,y,...rest){
   if(/^(N[0-9]+[A-Z]*|G-ABCD)$/.test(text)){
    const m=this.getTransform()
    window.printed.push({text,x:(m.a*x+m.c*y+m.e)/this.canvas.width,scale:m.a})
   }
   return draw.call(this,text,x,y,...rest)
  }
 })
 for(const [model,first,second] of [
  ['b764/UAL','N76065','N76064'],['b764/DAL','N839MH','N830MH'],
  ...['a320-jbu-rb','a320-jetblue','a320/JBU'].map(key=>[key,'N708JB','N519JB'])
 ]){
  for(const reg of [first,second,'','G-ABCD']){
   await page.goto('http://127.0.0.1:5183/fleet.html?'+new URLSearchParams({model,reg,a:'-90',e:'0',z:'1.22'}))
   await page.locator('#aircraft[data-ready="'+model+'"]').waitFor()
   const state=await page.evaluate(()=>({
    printed:window.printed,lettered:hangarQA.air.lettered,painted:hangarQA.air.painted,
    description:document.getElementById('stock').textContent,gl:hangarQA.air.renderer.getContext().getError()
   }))
   const expected=reg.startsWith('N')
   assert.equal(state.lettered,expected,model+' '+reg)
   assert.ok(state.painted&&!state.gl)
   assert.equal(state.description.includes('applied registration'),expected)
   assert.deepEqual(state.printed.map(v=>v.text),expected?[reg,reg]:[],model+' '+reg)
   if(expected){
    assert.ok(state.description.includes(reg))
    assert.ok(state.printed.every(v=>v.scale>0))
    assert.ok(state.printed.some(v=>v.x<.4)&&state.printed.some(v=>v.x>.6))
   }
   if(reg===first)await page.screenshot({path:'.local/qa/marks-'+model.replace('/','-')+'.png'})
  }
  console.log(model,'both sides, alternate number, blank and foreign registration passed')
 }
}finally{await browser.close()}
