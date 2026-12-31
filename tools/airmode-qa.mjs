// Verify the actual flight renderer with every archive rig. Use --all to
// exercise every selectable exterior and paint against one paused flight.
// Hold one recorded location, one renderer and one set of Google tiles.
import {chromium} from 'playwright'
import {mkdir,readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import fittings from '../src/archive-fittings.json' with {type:'json'}
import {fleet} from '../src/catalog.js'
import {hangarIndex} from '../src/hangar-index.js'
import {houseLayout} from '../src/house-layout.js'
import {resolveModel} from '../src/model-options.js'
const full=process.argv.includes('--all')
const neutral=process.argv.includes('--neutral')
const out='.local/qa/'+(neutral?'neutral-air':full?'fleet-air':'archive-air')
const read=async s=>JSON.parse(await readFile('public/data/'+s+'.json'))
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=metal','--mute-audio']})
try{
 await mkdir(out,{recursive:true})
 const page=await browser.newPage({viewport:full?{width:848,height:510}:{width:1080,height:640},reducedMotion:'reduce'})
 const issues=[]
 page.on('pageerror',err=>issues.push(err.message.split('?')[0].slice(0,120)))
 page.on('console',m=>{if(/Flight scene failed/.test(m.text()))issues.push(m.text().split('?')[0])})
 await page.route('**/api/traffic**',r=>r.fulfill({json:{now:Date.now(),flights:[]}}))
 await page.goto('http://127.0.0.1:5183/?replay=RPA5753&t=132&pause=1&sun=day',{waitUntil:'domcontentloaded'})
 await page.waitForFunction(()=>window.airQA?.active?.flying)
 await page.waitForTimeout(1000)
 const mapping=Object.fromEntries(Object.entries(fleet).map(([type,[key]])=>[key,type]))
 Object.assign(mapping,{b772:'B772',q400:'DH8D'})
 const lib={...await read('catalog'),detail:await read('detail')}
 const frames=hangarIndex(lib,lib.detail,await read('kit-names'))
 const jobs=neutral?frames.map(({type})=>({...resolveModel({type,id:'',reg:'',call:''},lib),id:type})):
  full?frames.flatMap(f=>f.variants):Object.keys(fittings).map(key=>({key,type:mapping[key],id:key}))
 const types=new Set()
 const start=await page.evaluate(()=>airQA.active.sample())
 await page.evaluate(()=>document.querySelector('#viewer').classList.add('hiddenUI'))
 let rendered=0
 for(const id of jobs){
  const {key,type}=id
  const state=await page.evaluate(async({id,start})=>{
   const {world:w,sound}=window.airQA
   const frame={...start,call:'QA',reg:'',id:'',type:id.type}
   const t=w.aircraft
   // Leave the normal update loop running so async mesh changes are
   // exercised during a frame and again in a complete terrain render.
   if(!await t.load(frame,id))throw Error('Interrupted load of '+id.id)
   sound.attach(t,id)
   w.draw(frame,1,false)
   await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
   return {ground:t.groundOffset,type:t.rig?.meta?.airframe,air:!!t.body,gl:t.renderer.getContext().getError(),
    painted:!!t.hasPaint,house:!!t.house,visible:!!t.painted,sites:sound.model.sites.length,ag:Math.round(w.last.agl),scene:!!w.scene,
    triangles:t.renderer.info.render.triangles}
  },{id,start})
  if(!full&&!neutral)assert.equal(state.type,key)
  if(neutral){
   assert.equal(id.paint,null,id.id)
   assert.equal(state.house,!!houseLayout(id),id.id)
   assert.equal(state.visible,state.house,id.id)
  }
  if(full)assert.equal(state.house,!!id.house,id.id)
  assert.ok(state.ground>0&&state.ground<17&&state.air&&state.scene&&(state.sites>0||type==='ASK2')&&state.ag>0,id.id+' '+JSON.stringify(state))
  assert.ok(state.triangles>0,id.id+' has no rendered triangles')
  if(id.paint)assert.ok(state.painted,id.id+' has no paint')
  assert.equal(state.gl,0)
  assert.deepEqual(issues,[])
  if(!full||!types.has(type)||id.original&&id.plain){
   await page.screenshot({path:out+'/'+(neutral?type:full?id.original?'original-'+key:type:key)+'.png'})
  }
  types.add(type)
  rendered++
  console.log('PASS',id.id,state.sites,state.ground.toFixed(2))
 }
 console.log(rendered,'exteriors and finishes on',types.size,'types')
 assert.deepEqual(issues,[])
}finally{await browser.close()}
