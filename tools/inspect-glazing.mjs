import {chromium} from 'playwright'
const b=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=metal']})
const page=await b.newPage({viewport:{width:1500,height:855}})
const label=process.argv[2]||'glass'
page.on('pageerror',e=>console.log(e.message.slice(0,200)))
page.on('console',e=>{if(['warning','error'].includes(e.type()))console.log(e.text().slice(-270))})
try{
 await page.goto('http://127.0.0.1:5183/tests/inspect.html')
 await page.waitForFunction(()=>window.show!=null)
 for(const [name,key,paint,orient,x,z] of [['exits-right','a320','DAL',1,.97,.94],['aft-right','a320','DAL',1,-13.7,.74],['forward-right','a320','DAL',1,10.8,.74],['mid','a320','DAL',-1,2.1,1.96],['end','a320','DAL',-1,-11,2.5],['first','a320','DAL',1,9.15,2.5],['exits','a320','DAL',-1,1.3,1.47],['nose','a320','DAL',-1,13.4,1.51],['forward','a320','DAL',-1,10.5,1.15],['sweep','a320','DAL',-1,6.6,.6]]){
  await page.evaluate(async({key,paint,orient,x,z})=>{
   await window.show(key,paint,orient*90,4,1.3)
   const a=window.inspectAircraft,cam=a.camera
   const aim=a.body.position.clone()
   aim.z+=-x;aim.x+=1.905*orient;aim.y+=3.11
   cam.position.copy(aim);cam.position.x+=orient*4;cam.position.y+=.23;cam.position.z-=x>12?2:.4
   cam.lookAt(aim)
   cam.fov=17/z
   cam.updateProjectionMatrix();a.renderer.render(a.scene,cam)
  },{key,paint,orient,x,z})
  await page.waitForTimeout(100)
  await page.screenshot({path:'.local/qa/'+label+'-'+name+'.png'})
 }
}finally{await b.close()}
