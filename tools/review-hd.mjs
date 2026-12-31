import {profiles} from '../src/profiles.js'
import {chromium} from 'playwright'
import sharp from 'sharp'
import fs from 'node:fs/promises'
import assert from 'node:assert/strict'
import {general} from '../src/general.js'
const [mode='paint',...chosen]=process.argv.slice(2)
const loft=mode.startsWith('profile')
const ga=mode.startsWith('ga')||loft
const folder='.local/qa/hd-'+mode
await fs.mkdir(folder,{recursive:true})
const viewport={width:864,height:493}
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--ignore-gpu-blocklist','--use-angle=metal']})
const page=await browser.newPage({viewport})
const errors=[]
let current
page.on('pageerror',e=>errors.push([current,e.message.slice(0,200)]))
page.on('console',m=>{if(['warning','error'].includes(m.type()))errors.push([current,m.text().slice(0,180)])})
page.on('response',r=>{if(r.status()>=400)errors.push([current,r.status(),new URL(r.url()).pathname])})
try{
 await page.goto('http://127.0.0.1:5183/tests/inspect.html')
 await page.waitForFunction(()=>window.hd!=null)
 if(process.env.STAGED==='1')await page.route('**/models/*.glb',async route=>{
  const k=new URL(route.request().url()).pathname.split('/').pop()
  if(!chosen.includes(k.split('.')[0]))return route.continue()
  return route.fulfill({path:'.local/qa/models/'+k,contentType:'model/gltf-binary'})
 })
 const hd=await page.evaluate(()=>window.hd)
 const cases=await page.evaluate(keys=>keys.flatMap(k=>{
  const variants=window.c.aircraft[k].profiles
  const ops=Object.keys(variants).filter((op,i,all)=>all.findIndex(id=>variants[op]===variants[id])===i)
  return ops.length?ops.map(op=>k+'/'+op):[k+(k==='epic'?'':'/reg')]
 }),Object.values(profiles).map(v=>v[0]))
 let keys=chosen.length?chosen:loft?cases:ga?[...Object.values(general).map(v=>v[0]),'e145/DAL']:Object.keys(hd.aircraft).sort()
 if(mode==='neutral'&&!chosen.length)keys=keys.filter((k,i)=>keys.findIndex(q=>hd.aircraft[q].af===hd.aircraft[k].af)===i)
 let pics=[],part=1,info={}
 const cols=4,w=464,h=265
 for(const [i,k] of keys.entries()){
  current=k
  const path=folder+'/'+k.replace('/','-')+'.png'
  const asset=ga?{op:k.split('/')[1]}:hd.aircraft[k]
  const plain=ga?!asset.op:mode==='neutral'||mode==='base'
  const angle=mode.endsWith('-landing')?52:mode.endsWith('-back')?126:mode==='reverse'?115:mode==='lower'?38:-49
  try{
   const meta=await page.evaluate(async({k,op,angle,mode})=>{
    if(mode==='lower'||mode.endsWith('-landing'))window.agl=95
    const a=await window.show(k,op,angle,window.agl!=null?-10:14,1.27)
    const plane=window.inspectAircraft
    const bad=plane.renderer.getContext().getError()
    return {span:a[0],paint:a[1],triangles:a[2],bad,paintedMaterials:[...plane.rig.materials].filter(m=>m.userData.painted).length,tex:plane.renderer.info.memory.textures}
   },{k:k.split('/')[0],op:plain?null:asset.op,mode,angle})
   info[k]=meta
   assert.equal(meta.bad,0);assert.ok(meta.triangles>3000&&meta.span>(ga?3:13)&&meta.span<100)
   assert.equal(meta.paint,!plain)
   if(!meta.paintedMaterials&&!ga)errors.push([k,'No independent paint material'])
   const screen=await page.screenshot({path})
   const name=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="32"><text x="12" y="21" font-family="Helvetica" font-size="15" font-weight="bold" fill="#204060">'+k+'</text></svg>')
   pics.push({input:await sharp(screen).resize(w,h).composite([{input:name,left:0,top:h-32}]).png().toBuffer(),top:Math.floor((i%16)/cols)*h,left:(i%cols)*w})
  }catch(e){errors.push([k,e.message.slice(0,170)])}
  if((i+1)%16===0||i+1===keys.length){
   const file=folder+'/set'+part+'.jpg'
   await sharp({create:{width:w*cols,height:h*(Math.floor((i%16)/cols)+1),channels:3,background:'#fff'}}).composite(pics).jpeg({quality:94}).toFile(file)
   console.log(file,i+1,'of',keys.length,errors.length,'issues')
   pics=[];part++
  }
 }
 await fs.writeFile(folder+'/review.json',JSON.stringify({info,errors},null,2))
 if(errors.length){console.log(errors.slice(0,7));process.exitCode=1}
}finally{await browser.close()}
