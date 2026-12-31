// Browser regression for the archive exteriors. Use npm run dev on port 5183.
// Exercise automatic controls and the geometry actually decoded by GLTFLoader.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import {hangarIndex} from '../src/hangar-index.js'
import versions from '../src/landing-gear-index.json' with {type:'json'}
const url=process.env.AIR_ORIGIN||'http://127.0.0.1:5183'
const addon=new Set([...Object.keys(versions),'an225'])
const keys=new Set(process.argv.length>2?process.argv.slice(2):addon)
if(keys.delete('--all')){
 const [base,detail,names]=await Promise.all(['catalog','detail','kit-names'].map(async name=>
  JSON.parse(await fs.readFile('public/data/'+name+'.json','utf8'))))
 for(const item of hangarIndex(base,detail,names)){
  for(const v of item.variants)if(!v.detail)keys.add(v.key)
 }
 for(const v of Object.keys(detail.aircraft))keys.add(v)
}
const fixed=new Set('ask21 b06 c150 c152 c172 c180 c182 c195 c208 sr22 dhc6 da40 heli aa1 pa28 p28a pa18 r22 r44 echo sira twen'.split(' '))
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=metal','--mute-audio']})
const issues=[]
try{
 const page=await browser.newPage({viewport:{width:1250,height:768},reducedMotion:'reduce'})
 page.on('pageerror',err=>issues.push(err.message))
 await page.goto(url+'/tests/inspect.html')
 await page.waitForFunction(()=>window.show!=null)
 for(const key of keys){
  const report=await page.evaluate(async ({key,attachment})=>{
   const air=inspectAircraft
   await show(key,null,-46,-13)
   const r=air.rig
   if(!r?.surfaces.some(s=>s.motions.some(m=>m.c==='gear')))return {fixed:true}
   const f={gs:146,heading:0,track:0,rate:0,roll:0}
   const doors=[],stations=[],travel=[]
   for(const s of r.surfaces){
    if(!s.motions.some(m=>m.c==='gear'))continue
    if(s.node.userData.station)stations.push(s.node)
    else doors.push(s.node)
   }
   const v=air.pivot.position.clone()
   function low(part){
    let bottom=Infinity
    part.traverseVisible(n=>{
     if(!n.isMesh)return
     const p=n.geometry.attributes.position
     for(let i=0;i<p.count;i++){
      v.fromBufferAttribute(p,i).applyMatrix4(n.matrixWorld)
      bottom=Math.min(bottom,v.y+air.groundOffset)
     }
    })
    return bottom
   }
   let doorMinimum=Infinity,at=0
   function step(h,time,extra={}){
    air.animate({...f,...extra},h,time,1)
    air.pivot.updateMatrixWorld(true)
    travel.push(r.state.gear)
    if(attachment&&!extra.rate)for(const d of doors){
     const y=low(d)
     if(y<doorMinimum){doorMinimum=y;at=r.state.gear}
    }
   }
   const pose=()=>[...doors,...stations].flatMap(n=>[+n.visible,...n.matrix.elements])
   const diff=(a,b)=>Math.max(...a.map((v,i)=>Math.abs(v-b[i])))
   r.started=false
   step(970,0)
   const start=pose()
   step(605,1120)
   const swing=diff(start,pose())
   for(let j=2;j<=20;j++)step(605-j*3,1120+j*300)
   step(10,7300,{gs:35})
   const extended=pose()
   // A separately hinged truck carries the tyres instead of its parent strut.
   const bottoms=stations.filter(n=>!stations.some(t=>t.userData.station===n.userData.station+' beam')).map(low)
   step(0,8000,{onGround:true,gs:30})
   step(180,9000,{rate:850})
   step(220,11600,{rate:850})
   step(420,19100,{rate:850})
   const drift=diff(start,pose())
   return {stations:stations.length,doors:doors.length,swing,stroke:diff(start,extended),
    floor:Math.min(...bottoms),ceiling:Math.max(...bottoms),doorMinimum,at,
    drift,gear:[travel[0],travel[1],travel.at(-5),travel.at(-1)],gl:air.renderer.getContext().getError()}
  },{key,attachment:addon.has(key)})
  console.log(key,JSON.stringify(report))
  try{
   assert.equal(!!report.fixed,fixed.has(key),key+' unexpected gear capability')
   if(report.fixed)continue
   if(addon.has(key)){
    assert.ok(report.stations>=3&&report.doors>=2,key+' missing hardware')
    assert.ok(report.floor>=-.005&&report.ceiling<.005,key+' wheels not on the surface')
    assert.ok(report.doorMinimum>=-.005,key+' door through surface')
   }
   assert.ok(report.swing>.02&&report.stroke>.02,key+' did not move')
   assert.ok(report.drift<1e-5,key+' did not return to the original pose')
   assert.ok(report.gear[0]===0&&report.gear[1]>0&&report.gear[1]<.2&&report.gear[2]===1&&report.gear[3]===0)
   assert.equal(report.gl,0)
  }catch(e){issues.push(key+' '+e.message)}
 }
 assert.deepEqual(issues,[])
 console.log('Verified',keys.size,'exteriors')
}finally{await browser.close()}
