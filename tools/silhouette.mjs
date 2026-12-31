// Orthographic validation of the running exterior against the local airport
// planning reference. Output stays in the ignored inspection directory.
import {chromium} from 'playwright'
import fs from 'node:fs/promises'
const lines=JSON.parse(await fs.readFile('.local/inspect/717-lines.json'))
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=metal']})
const page=await browser.newPage({viewport:{width:1680,height:480}})
try{
 await page.goto('http://127.0.0.1:5183/tests/inspect.html')
 await page.waitForFunction(()=>window.show!=null)
 await page.evaluate(async()=>{window.agl=35;window.registration='N992AT';await window.show('b712','DAL',-90,0,1.3)})
 for(const view of ['side','front','top']){
  await page.setViewportSize({width:1680,height:view==='top'?1250:480})
  await page.evaluate(({view,lines})=>{
   const a=window.inspectAircraft,cam=a.sun.shadow.camera.clone()
   const scale=40,w=innerWidth,h=innerHeight
   a.renderer.setSize(w,h,false)
   Object.assign(cam,{left:-w/2/scale,right:w/2/scale,bottom:-h/2/scale,top:h/2/scale,near:.1,far:170})
   cam.updateProjectionMatrix()
   a.body.position.set(0,-4.425,-18.8976)
   a.pivot.rotation.set(0,0,0)
   a.rig.started=false;a.rig.meta.detents={landing:0}
   a.rig.animate({gs:128,rate:-400},30,10,1)
   a.scene.traverse(n=>{if(n.isSprite)n.visible=false})
   if(view==='side')cam.position.set(-70,0,0)
   if(view==='front')cam.position.set(0,0,-70)
   if(view==='top'){cam.position.set(0,70,0);cam.up.set(1,0,0)}
   cam.lookAt(0,0,0)
   a.renderer.render(a.scene,cam)
   document.querySelector('#overlay')?.remove()
   const overlay=document.createElement('canvas')
   overlay.id='overlay';overlay.style.cssText='position:absolute;inset:0;background:transparent'
   overlay.width=w;overlay.height=h;document.body.appendChild(overlay)
   const context=overlay.getContext('2d')
   const [cx,cy]=view==='front'?[799.25,631.73+4.425/.0254]:[1734.81+18.8976/.0254,view==='side'?389+4.425/.0254:1522.405]
   context.strokeStyle='rgba(233,54,46,.78)'
   context.lineWidth=1.28
   for(const [i,pts] of lines.entries()){
    if(i>1182)continue
    const [x,y]=pts[0]
    if(view==='top'?x<1600||y<932:view==='side'?x<1600||y>932:x>1600)continue
    context.beginPath()
    for(const [x,y] of pts)context.lineTo(w/2+(x-cx)*scale*.0254,h/2-(y-cy)*scale*.0254)
    context.stroke()
   }
  },{view,lines})
  await page.screenshot({path:'.local/qa/'+view+'-comparison.png'})
 }
}finally{await browser.close()}
