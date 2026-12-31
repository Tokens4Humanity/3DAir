// Actual production meshes and browser controls. Select by exterior ID so
// EVERY airline sharing one of the fitted airframes runs through the cycle.
import {chromium} from 'playwright'
import fs from 'node:fs/promises'
import assert from 'node:assert/strict'
const tag=process.argv[2]||'bays'
const detail=JSON.parse(await fs.readFile('public/data/detail.json'))
const fleet=Object.keys(detail.aircraft).filter(key=>/^(a223|b763|b763f|b762f)$/.test(detail.aircraft[key].af))
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=metal','--mute-audio']})
const issues=[]
try{
 await fs.mkdir('.local/qa',{recursive:true})
 const page=await browser.newPage({viewport:{width:1176,height:756}})
 page.on('pageerror',err=>issues.push(err.message))
 page.on('console',e=>{if(e.type()==='error')issues.push(e.text().slice(0,170))})
 for(const [i,key] of fleet.entries()){
  const a=key.startsWith('a223'),short=key.startsWith('b762')
  const view=a?'a=-141&e=-37&z=4.5&point=-2,-2.62,-.80':
   'a=-144&e=-40&z=4.45&point=-3.3,-4.44,'+(short?-.48:-.54)
  await page.goto('http://127.0.0.1:5183/fleet.html?model='+key+'&'+view)
  await page.waitForFunction(()=>document.querySelector('#aircraft').dataset.ready)
  const report=await page.evaluate(()=>{
   const {air}=window.hangarQA
   const rig=air.rig
   const parts=rig.surfaces.filter(s=>s.node.userData.reconstructed)
   const points=new Set(parts.map(s=>s.node.userData.m[0]))
   const stages=[]
   for(const gear of [0,.166,.175,.42,.55,.81,.844,1,.65,.25,0]){
    air.animate({gs:0,heading:0,rate:0,roll:0},0,0,1,{gear,flaps:0,phase:0})
    air.pivot.updateMatrixWorld(true)
    const elements=[...points].map(i=>rig.motions[i].matrix.elements)
    const angle=m=>Math.acos(Math.max(-1,Math.min(1,(m[0]+m[5]+m[10]-1)/2)))
    const doorAngles=elements.map(angle)
    const legs=rig.surfaces.filter(s=>s.internal&&s.motions[0].c==='gear').map(s=>angle(s.motions[0].matrix.elements))
    const invalid=rig.surfaces.some(s=>!s.node.matrixWorld.elements.every(Number.isFinite))
    stages.push({gear,doors:doorAngles.filter(v=>v>1.3).length,legs:legs.filter(v=>v>1.3).length,invalid})
   }
   return {id:document.querySelector('#aircraft').dataset.ready,hinges:points.size,stages,
    info:document.querySelector('#equipment').textContent,track:rig.meta.dims.track,
    error:air.renderer.getContext().getError()}
  })
  assert.equal(report.id,key)
  assert.equal(report.hinges,a?6:8)
  assert.equal(report.track,a?6.731:9.30)
  assert.match(report.info,/reconstructed/)
  const stages=report.stages
  assert.ok(stages.every(p=>!p.invalid))
  assert.equal(stages[0].doors,0)
  assert.equal(stages[1].doors,report.hinges)
  assert.ok(stages[1].legs>0)
  assert.equal(stages[6].doors,report.hinges)
  assert.equal(stages[6].legs,0)
  assert.equal(stages[7].doors,4)
  assert.equal(stages.at(-1).doors,0)
  assert.equal(report.error,0)
  for(const [stage,pos] of [['mid',47],['down',100]]){
   await page.evaluate(v=>{
    const el=document.querySelector('#gearRange')
    el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}))
   },pos)
   await page.waitForFunction(v=>window.hangarQA.air.rig.state.gear===v/100,pos)
   await page.screenshot({path:'.local/qa/'+tag+'-'+i+'-'+stage+'.png'})
  }
  await page.locator('#paint').click()
  assert.equal(await page.evaluate(()=>window.hangarQA.air.painted),false)
  console.log('PASS',i,key,report.hinges,'hinges')
 }
 assert.deepEqual(issues,[])
}finally{
 await browser.close()
}

