import {chromium} from 'playwright'
import sharp from 'sharp'
import assert from 'node:assert/strict'
const b=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=metal']})
const page=await b.newPage({viewport:{width:1660,height:1010}})
const errors=[]
page.on('pageerror',e=>errors.push(e.message.slice(0,200)))
page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(-235))})
try{
 await page.goto('http://127.0.0.1:5183/tests/inspect.html')
 await page.waitForFunction(()=>window.show!=null)
 for(const [key,paint,angle] of [['a320','DAL',-90],['a21n-delta','DAL',-90],['b77w-united','UAL',-90]]){
  await page.evaluate(async({key,paint,angle})=>{
   const {finishStrength}=await import('/src/finish.js')
   window.strength=finishStrength
   await window.show(key,paint,angle,3,1.3)
   const a=window.inspectAircraft,cam=a.camera
   const aim=a.pick(-.13,.027)||a.pick(-.15,0)||a.pick(-.13,-.04)||a.pick(0,0)
   if(!aim)throw Error('Target missing')
   const focus=a.pivot.localToWorld(aim.clone())
   focus.y+=.49
   const d=cam.position.distanceTo(focus)
   cam.fov=2*Math.atan(.64/d)*180/Math.PI
   cam.lookAt(focus);cam.updateProjectionMatrix();a.renderer.shadowMap.enabled=false
   a.sun.position.set(-80,65,0);a.sun.intensity=2.2
   a.renderer.render(a.scene,cam)
  },{key,paint,angle})
  await page.waitForTimeout(330)
  const list=[]
  for(const amount of [0,1]){
   await page.evaluate(amount=>{
    const a=window.inspectAircraft
    window.strength.value=amount
    a.renderer.render(a.scene,a.camera)
   },amount)
   const shot=await page.screenshot({path:'.local/qa/'+(process.argv[2]||'coat')+'-'+key+'-'+amount+'.png'})
   list.push(await sharp(shot).removeAlpha().raw().toBuffer())
  }
  let sq=0,total=0,max=0
  for(let i=0;i<list[0].length;i++){
   const d=Math.abs(list[0][i]-list[1][i])
   if(d>0)total++
   sq+=d*d;max=Math.max(max,d)
  }
  console.log(key,{total,max,rms:Math.sqrt(sq/list[0].length)})
  assert(total>5000,'No material contrast on '+key)
 }
 assert.deepEqual(errors,[])
} catch(e){console.error(e.message,errors);process.exitCode=1}
finally{await b.close()}
