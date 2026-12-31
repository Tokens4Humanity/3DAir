import {chromium} from 'playwright'
import sharp from 'sharp'
import fs from 'node:fs/promises'
import path from 'node:path'
const file=process.argv[2]||'fans'
const dir='.local/qa/'+file
await fs.mkdir(dir,{recursive:true})
const engines=JSON.parse(await fs.readFile('.local/inspect/engines.json'))
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=metal']})
const page=await browser.newPage({viewport:{width:520,height:475}})
page.on('pageerror',e=>console.log(e.message.slice(0,200)))
page.on('console',e=>{if(['warning','error'].includes(e.type()))console.log(e.text().slice(-270))})
try{
 await page.goto('http://127.0.0.1:5183/tests/inspect.html')
 await page.waitForFunction(()=>window.show!=null)
 const hd=await page.evaluate(()=>window.hd)
 const keys=process.argv.slice(3)
 const all=keys.length?keys:Object.keys(engines)
 const cols=4,w=270,h=238
 let pics=[]
 for(let i=0;i<all.length;i++){
  const af=all[i]
  const pref={a35k:'a35k-baw-rb','b789-current':'b789-current-virgin-atlantic',b77w:'b77w-united',a21n:'a21n-delta',a320:'a320-delta'}
  const k=pref[af]||Object.keys(hd.aircraft).find(k=>hd.aircraft[k].af===af)
  const inlet=engines[af].filter(v=>v.p[0]<0).sort((a,b)=>b.r-a.r)[0]
  await page.evaluate(async({k,inlet})=>{
   window.registration=''
   await window.show(k,window.hd.aircraft[k].op,-25,0,1.4)
   const {p,r,depth}=inlet
   const a=window.inspectAircraft,cam=a.camera
   a.renderer.shadowMap.enabled=false
   const t=a.body.position.clone()
   t.x+=p[0];t.y+=p[1];t.z+=p[2]+(depth[0]+depth[1])*.5
   cam.position.copy(t);cam.position.x-=r*2.7;cam.position.y+=r*.55;cam.position.z-=r*7.65
   cam.fov=27;cam.updateProjectionMatrix();cam.lookAt(t)
  },{k,inlet})
  if(process.env.PROBE_INLET)console.log(af,await page.evaluate(async()=>{
    const a=window.inspectAircraft, {Raycaster,Vector2}=await import('/node_modules/three/build/three.module.js')
    const ray=new Raycaster(),hits=[]
    a.camera.updateMatrixWorld()
    for(const [x,y] of [[.444,.26],[.46,.32],[.54,.27],[.51,.34],[.51,.5],[.32,.68]]){
     ray.setFromCamera(new Vector2(x*2-1,1-y*2),a.camera)
     const h=ray.intersectObject(a.body,true).find(r=>r.object.isMesh)
     if(h)hits.push([x,y,h.object.material.name,h.object.material.userData.fanPart||'',h.point.clone().sub(a.body.position).toArray().map(v=>Math.round(v*100)/100).join(';')])
    }
    return hits
  }))
  for(const [j,paint] of [false,true].entries()){
   await page.evaluate(paint=>{const a=window.inspectAircraft;a.toggle(paint);a.renderer.render(a.scene,a.camera)},paint)
   const p=path.join(dir,af+(j?'-paint':'')+'.png')
   const shot=await page.screenshot({path:p})
   const name=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="264" height="22"><text x="5" y="17" font-size="15" font-weight="bold" fill="#204060">'+af+'</text></svg>')
   pics.push({input:await sharp(shot).resize(w,h).composite([{input:name,left:0,top:0}]).png().toBuffer(),top:(Math.floor(i/2)%5)*h,left:((i%2)*2+j)*w})
  }
  if((i+1)%10===0||i+1===all.length){
   const path=dir+'/set'+(1+Math.floor(i/10))+'.jpg'
   await sharp({create:{width:w*cols,height:h*(Math.floor(i/2)%5+1),channels:3,background:'#fff'}}).composite(pics).jpeg({quality:92}).toFile(path)
   console.log(path)
   pics=[]
  }
 }
}finally{await browser.close()}
