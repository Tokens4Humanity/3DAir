import fs from 'node:fs/promises'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import fittings from '../src/archive-fittings.json' with {type:'json'}
const tag=process.argv[2]||'archive'
const keys=process.argv.length>3?process.argv.slice(3):Object.keys(fittings)
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=metal','--mute-audio']})
try{
 const page=await browser.newPage({viewport:{width:1020,height:670},reducedMotion:'reduce'})
 const issues=[]
 await fs.mkdir('.local/qa',{recursive:true})
 page.on('pageerror',e=>issues.push(e.message))
 page.on('console',m=>{if(m.type()==='error')issues.push(m.text().slice(0,125))})
 const shot=async n=>{
  await page.waitForTimeout(96)
  await page.screenshot({path:'.local/qa/'+tag+'-'+n+'.png'})
 }
 for(const k of keys){
  const fit=fittings[k],flaps=fit.motions.filter(m=>m.c==='flaps')
  const rotors=fit.motions.filter(m=>m.t==='s'&&!m.a[0])
  await page.goto('http://127.0.0.1:5183/fleet.html?model='+k)
  await page.waitForFunction(k=>document.querySelector('#aircraft').dataset.ready===k,k)
  const report=await page.evaluate(()=>{
   const {controls,sound,air}=hangarQA
   const frame={heading:0,track:0,rate:0,roll:0,gs:0}
   const meshes=[]
   air.body.traverse(n=>{if(n.isMesh)meshes.push(n)})
   const fixed=meshes.filter(n=>!n.parent.userData.m)
   const poses=value=>{
    air.animate(frame,0,0,1,{gear:0,phase:2.33*value,flaps:value})
    air.pivot.updateMatrixWorld(true)
    return meshes.map(n=>n.matrixWorld.elements.slice())
   }
   const start=poses(0),end=poses(1),back=poses(0)
   const diff=(a,b)=>a.some((x,i)=>Math.abs(x-b[i])>.000001)
   return {enabled:controls.enabled,sources:sound.model.sites.length,
    count:air.rig.surfaces.filter(s=>s.motions.some(m=>m.c!=='gear')).length,fixed:fixed.length,changed:meshes.filter((n,i)=>diff(start[i],end[i])).length,
    drift:meshes.filter((n,i)=>diff(start[i],back[i])||fixed.includes(n)&&diff(start[i],end[i])).length,
    error:air.renderer.getContext().getError()}
  })
  assert(report.enabled.spin)
  assert.equal(report.enabled.flaps,!!flaps.length,k)
  assert.equal(report.sources,rotors.length,k)
  assert.equal(report.count,fit.motions.length)
  assert(report.fixed&&report.changed>=Object.keys(fit.parts).length,k)
  assert.equal(report.drift,0)
  assert.equal(report.error,0)
  await page.click('#adjust')
  await page.click('[data-part=engine]')
  await page.click('#adjust')
  await shot(k+'-still')
  await page.keyboard.press('e')
  await page.waitForTimeout(430)
  await shot(k+'-spin')
  if(flaps.length){
   await page.click('#adjust')
   await page.click('[data-part=wing]')
   await page.evaluate(()=>{
    const r=document.querySelector('#flapsRange');r.value=100
    r.dispatchEvent(new Event('input',{bubbles:true}))
   })
   await page.click('#adjust')
   await page.waitForFunction(()=>hangarQA.controls.position.flaps===1)
   await shot(k+'-wing')
  }
  console.log('PASS',k,report.sources,'sites',report.changed,'moving meshes',report.fixed,'fixed')
 }
 assert.deepEqual(issues,[])
}finally{await browser.close()}
