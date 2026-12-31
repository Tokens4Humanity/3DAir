import {chromium} from 'playwright'
import fs from 'node:fs/promises'
import assert from 'node:assert/strict'
import sharp from 'sharp'
const [name='gear',model='a320',op='DAL']=process.argv.slice(2)
const dir='.local/qa/'+name
await fs.mkdir(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--ignore-gpu-blocklist','--use-angle=metal']})
const issues=[]
try{
const page=await browser.newPage({viewport:{width:1296,height:752}})
page.on('pageerror',e=>issues.push(e.message))
page.on('console',m=>{if(['warning','error'].includes(m.type()))issues.push(m.text().slice(0,200))})
await page.goto('http://127.0.0.1:5183/tests/inspect.html')
await page.waitForFunction(()=>window.show!=null)
await page.evaluate(([key,op])=>window.show(key,op||null,-47,-26),[model,op])
const results=[]
for(const n of [0,1,2,3,4,5,6,7,8,9,10]){
 let state=await page.evaluate(n=>{
  const air=window.inspectAircraft
  const p=air.pivot.position.clone()
  const f={gs:132,heading:0,track:0,rate:-240,roll:0}
  const target=p.clone()
  const rig=air.rig
  rig.started=false;rig.last=0;rig.phase=.88
  rig.animate({...f,gs:340},2000,0,1)
  for(let i=1;i<=n*7;i++)rig.animate(f,75,i*100,1)
  const clock=n*700
  air.draw(f,p.set(-.58,-.61,-.58).multiplyScalar(air.span),29,75,target,clock)
  const nodes=rig.surfaces.filter(s=>/wheel set/.test(s.node.userData.part||'')&&s.node.name.includes('Tire')).map(s=>{
   const o=s.node
   o.geometry.computeBoundingBox()
   return {id:o.name,p:o.geometry.boundingBox.getCenter(p.clone()).applyMatrix4(o.matrixWorld).toArray(),visible:o.visible}
  })
  return {clock,state:{...rig.state},nodes,err:air.renderer.getContext().getError()}
 },n)
 results.push(state)
 assert.ok(Math.abs(state.state.gear-n/10)<.00001)
 assert.equal(state.err,0)
 await page.screenshot({path:dir+'/g'+n+'.png'})
 if(![2,3,5,8,10].includes(n)||model!=='a320')continue
 for(const focus of ['nose','main','wing']){
  await page.evaluate(({focus,n})=>{
   const air=window.inspectAircraft,clock=n*700
   const aim=air.pivot.position.clone()
   const [x,y,z,az,el,scope]=({nose:[0,-.55,-11.15,-47,-26,4.2],main:[-2.85,.02,1.43,-24,-39,5.9],wing:[-6,1.7,3.8,-143,-10,5.25]})[focus]
   aim.set(x,y,z).applyMatrix4(air.body.matrixWorld)
   const a=az*Math.PI/180,e=el*Math.PI/180
   const v=aim.clone().set(Math.sin(a)*Math.cos(e),Math.sin(e),-Math.cos(a)*Math.cos(e)).multiplyScalar(air.span).add(aim)
   air.draw({gs:132,heading:0,track:0,rate:-240,roll:0},v,scope,75,aim,clock)
  },{focus,n})
  await page.screenshot({path:dir+'/'+focus+n+'.png'})
 }
}
await fs.writeFile(dir+'/data.json',JSON.stringify(results,null,1))
console.log(results.at(-1),issues)
if(model==='a320'){
 const [nose,port,star]=['Nose','Port','Starboard'].map(label=>results.at(-1).nodes.find(s=>s.id.startsWith(label)).p)
 assert.ok(Math.abs(star[0]-port[0]-7.59)<.001)
 assert.ok(Math.abs(port[2]-nose[2]-12.64)<.001)
 console.log('Track',star[0]-port[0],'wheelbase',port[2]-nose[2])
}
assert.deepEqual(issues,[])
}finally{await browser.close()}
