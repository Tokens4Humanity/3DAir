import {chromium} from 'playwright'
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=metal']})
const page=await browser.newPage({viewport:{width:1512,height:880}})
page.on('pageerror',err=>console.log(err.message.split('?')[0]))
const label=process.argv[2]||'flyin',target=process.argv[3]||'DAL1226&t=560'
try{
 await page.goto('http://127.0.0.1:5183/?replay='+target,{waitUntil:'domcontentloaded'})
 await page.waitForFunction(()=>window.airQA?.world.photo,null,{timeout:17000})
 await page.evaluate(()=>{
  let w=window.airQA.world
  window.quality=[];let frame=[],last=0
  w.photo.tileVisible.addEventListener(t=>{
   if(w.overview?.rendering)return
   const c=w.scene.camera
   const C=w.C
   const u=t.boundingSphere
   const offset=C.Cartesian3.subtract(u.center,c.positionWC,new C.Cartesian3())
   let a=C.Cartesian3.dot(offset,c.directionWC)
   if(a<0)return
   const d=Math.sqrt(Math.max(0,C.Cartesian3.magnitudeSquared(offset)-a*a))
   if(d<u.radius*1.1)frame.push([t.geometricError,Math.round(a),Math.round(u.radius),Math.round(t.geometricError*innerHeight/(2*Math.tan(c.frustum.fovy*.5)*a)),Math.round(t._screenSpaceError)])
  })
  w.scene.postRender.addEventListener(()=>{
   let t=performance.now()
   if(t-last>135){
    last=t
    window.quality.push([Math.round(t),Math.round((w.last?.progress||0)*100),w.photo.statistics?.selected,w.photo.tilesLoaded,frame.length,frame.sort((a,b)=>a[3]-b[3])[0]])
   }
   frame=[]
  })
 })
 for(let i=0;i<14;i++){
  await page.waitForTimeout(112)
  await page.screenshot({path:'.local/qa/'+label+i+'.png',type:'png'})
 }
 console.log((await page.evaluate(()=>window.quality)).map(a=>a.join(' ')).join('\n'))
}finally{await browser.close()}
