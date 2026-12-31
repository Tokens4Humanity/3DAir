import {chromium} from 'playwright'
import fs from 'node:fs/promises'
import assert from 'node:assert/strict'
const dir='.local/qa/'+(process.argv[2]||'logo')
await fs.mkdir(dir,{recursive:true})
const b=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=metal']})
const issues=[]
try{
 const page=await b.newPage({viewport:{width:1140,height:680}})
 page.on('pageerror',e=>issues.push(e.message.split('?')[0].slice(0,170)))
 page.on('console',e=>{if(e.type()==='error')issues.push(e.text().split('?')[0].slice(0,190))})
 await page.goto('http://127.0.0.1:5183/tests/inspect.html')
 await page.waitForFunction(()=>window.hd!=null)
 const keys=await page.evaluate(()=>['a320',...Object.entries(window.hd.aircraft).filter(([,v])=>['a319','a320','a20n','a321','a21n'].includes(v.af)).map(([k])=>k)])
 const shots=['a320','a21n-delta','a319-united','a20n-avianca','a320-american','a321-jetblue']
 for(const k of keys){
  await page.evaluate(k=>window.show(k,k==='a320'?'DAL':window.hd.aircraft[k].op),k)
  for(const mode of ['approach','cruise']){
   const state=await page.evaluate(mode=>{
    const a=window.inspectAircraft,rig=a.rig,approach=mode==='approach'
    const t=570
    a.illuminate({x:.292,y:.956,z:-.37,day:0,warm:0,strength:0,shade:.1},t)
    const v=a.pivot.position.clone().set(-.91,.132,-.49).multiplyScalar(a.span)
    rig.started=false
    a.draw({gs:approach?135:383,heading:0,track:0,roll:0,rate:approach?-680:0},v,38,approach?210:9650,null,t)
    let mats=0
    a.body.traverse(n=>{if(n.isMesh&&n.material.userData.logoLamp===rig.logoLamp)mats++})
    return {mats,blend:rig.logoLamp?.value.w,flaps:rig.state.flaps,lights:rig.lights.filter(l=>l.n.visible).map(l=>l.k),pick:!!a.pick(0,0),gl:a.renderer.getContext().getError()}
   },mode)
   assert.ok(state.mats>0,k+' missing tail material')
   assert.equal(state.blend,+(mode==='approach'),k)
   assert.ok(state.lights.includes('nav'),k)
   if(mode==='cruise')assert.ok(!state.lights.includes('landing'),k)
   assert.equal(state.gl,0,k)
   if(shots.includes(k)){
    await page.evaluate(()=>document.querySelector('canvas').style.background='linear-gradient(180deg,#0c1024,#343f57)')
    await page.screenshot({path:dir+'/'+k+'-'+mode+'.png'})
    assert.ok(state.pick,'unable to pick '+k)
   }
  }
 }
 console.log('Verified night approach and cruise on',keys.length,'exteriors')
 assert.deepEqual(issues,[])
}finally{await b.close()}
