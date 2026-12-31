import {chromium} from 'playwright'
import fs from 'node:fs/promises'
import sharp from 'sharp'
import assert from 'node:assert/strict'
const [name='triple',...only]=process.argv.slice(2)
const dir='.local/qa/'+name
await fs.mkdir(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=metal']})
const issues=[]
try{
 const page=await browser.newPage({viewport:{width:1200,height:690}})
 page.on('pageerror',e=>issues.push(e.message))
 page.on('console',m=>{if(['warning','error'].includes(m.type()))issues.push(m.text().slice(-270))})
 await page.goto('http://127.0.0.1:5183/tests/inspect.html')
 await page.waitForFunction(()=>window.show!=null)
 const keys=only.length?only:await page.evaluate(()=>Object.keys(window.hd.aircraft).filter(k=>k.startsWith('b77')))
 const poses=[['face',-38,10,5.8,2],['port',-89,7,6,3],['right',83,-4,6,3],['detail',-69,12,2.4,2.1],['center',1,5,4,2.4]]
 let tiles=[]
 for(const k of keys){
  await page.evaluate(k=>window.show(k,window.hd.aircraft[k].op),k)
  for(const [pose,az,el,h,z]of poses.slice(0,only.length?5:3)){
   await page.evaluate(({az,el,h,z})=>{
    const a=window.inspectAircraft,center=a.pivot.position.clone().set(0,6.11+a.body.position.y,z+a.body.position.z)
    const theta=az*Math.PI/180,phi=el*Math.PI/180
    const delta=center.clone().set(Math.sin(theta)*Math.cos(phi),Math.sin(phi),-Math.cos(theta)*Math.cos(phi)).multiplyScalar(44)
    const pos=center.clone().add(delta)
    const f={gs:345,heading:0,track:0,roll:0,rate:0}
    a.draw(f,pos,Math.atan(h/2/delta.length())*360/Math.PI,2000,center,750)
   },{az,el,h,z})
   const path=dir+'/'+k+'-'+pose+'.png'
   tiles.push({path,buf:await page.screenshot({path})})
  }
 }
 const cols=only.length?5:3,w=372,h=214,step=cols*7
 for(let j=0;j<tiles.length;j+=step){
  const list=tiles.slice(j,j+step)
  const inputs=await Promise.all(list.map(async(v,i)=>{
   const label=v.path.split('/').pop().split('.png')[0]
   const tag=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="370" height="22"><text x="10" y="16" font-family="Helvetica" font-size="13" fill="#204060">'+label+'</text></svg>')
   return {input:await sharp(v.buf).resize(w,h).composite([{input:tag,left:0,top:0}]).png().toBuffer(),top:h*Math.floor(i/cols),left:(i%cols)*w}
  }))
  await sharp({create:{width:cols*w,height:h*Math.ceil(list.length/cols),channels:3,background:'white'}}).composite(inputs).jpeg({quality:92}).toFile(dir+'/set'+(j/step+1)+'.jpg')
 }
 console.log(tiles.length,issues)
 assert.deepEqual(issues,[])
}finally{await browser.close()}
