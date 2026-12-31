import {chromium} from 'playwright'
import fs from 'node:fs/promises'
import sharp from 'sharp'
import assert from 'node:assert/strict'
import {wraps} from '../src/wrap-index.js'
const [name='wrap',...keys]=process.argv.slice(2)
const dir='.local/qa/'+name
await fs.mkdir(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=metal']})
const issues=[]
const sample={}
try{
 for(const file of await fs.readdir('.local/inspect/regions')){
  if(!file.endsWith('.json'))continue
  for(const f of JSON.parse(await fs.readFile('.local/inspect/regions/'+file)).flights){
   if(f.reg&&f.call)sample[f.type+'-'+f.call.slice(0,3)]=f.reg
  }
 }
}catch{}
try{
 const page=await browser.newPage({viewport:{width:1250,height:500},reducedMotion:'reduce'})
 page.on('pageerror',err=>issues.push(err.message.slice(0,400)))
 page.on('console',m=>{if(['warning','error'].includes(m.type())&&!/WebGL.*STALL/.test(m.text()))issues.push(m.text().split('?')[0].slice(0,490))})
 page.on('response',r=>{if(!r.ok()&&r.status()!==304)issues.push([r.status(),r.url().split('?')[0].slice(0,110)])})
 await page.goto('http://127.0.0.1:5183/tests/inspect.html')
 await page.waitForFunction(()=>window.show!=null)
 const visited=new Set(),pairs=[]
 for(const {id,op,type,source,scheme} of wraps){
  const key=type+'-'+op
  if(keys.length&&!keys.includes(key)&&!keys.includes(scheme)&&!keys.includes(type)&&!keys.includes('*'))continue
  const hash=scheme+'|'+type+'|'+source
  if(visited.has(hash)&&!keys.includes('*'))continue
  visited.add(hash)
  const reg=sample[key]||''
  const t=await page.evaluate(async({op,type,id,reg})=>{
   const a=window.inspectAircraft
   const {hangarIndex}=await import('/src/hangar-index.js')
   const v=hangarIndex(window.c,window.hd).find(x=>x.type===type)?.variants.find(x=>x.id===id)
   if(!v)throw Error('Missing '+id)
   const f={reg,heading:0,track:0,rate:0,roll:0,gs:350}
   const ok=await a.load(f,v)
   a.resize(innerWidth,innerHeight,1)
   window.exterior=(degrees,elevation,paint)=>{
    a.toggle(paint)
    const b=degrees*Math.PI/180,e=elevation*Math.PI/180
    const l=v.detail?.length||a.span
    const d=l*1.72
    a.draw(f,a.pivot.position.clone().set(Math.sin(b)*d*Math.cos(e),Math.sin(e)*d,-Math.cos(b)*d*Math.cos(e)),14.8,1700,null,0)
    return a.renderer.domElement.toDataURL('image/png').split(',')[1]
   }
   return {ok,painted:a.painted,lettered:a.lettered,mat:[...a.materials].filter(m=>m.userData.film).map(m=>m.name).join('|')}
  },{op,type,id,reg})
  console.log(key,reg,t.ok,t.painted,t.lettered,t.mat)
  assert.ok(t.ok&&t.painted&&t.mat)
  const imgs=[]
  for(const [suffix,angle,e,paint] of [['L',-79,6,true],['R',88,1,true],['B',-64,9,false]]){
   const b64=await page.evaluate(([a,e,p])=>window.exterior(a,e,p),[angle,e,paint])
   const img=await sharp(Buffer.from(b64,'base64')).flatten({background:'#e7edf4'}).png().toBuffer()
   await fs.writeFile(dir+'/'+key+suffix+'.png',img)
   imgs.push(img)
  }
  const i=pairs.length%5
  pairs.push({key,imgs,i})
  if(issues.length){console.log(issues.slice(0,3));throw Error('WebGL warning on '+key)}
 }
 await fs.writeFile(dir+'/pairs.json',JSON.stringify(pairs.map(v=>v.key)))
 for(let j=0;j<pairs.length;j+=5){
  const group=pairs.slice(j,j+5)
  const rows=await Promise.all(group.flatMap(({key,i,imgs})=>imgs.map(async(img,side)=>{
   const buffer=await sharp(img).resize(604,242).extract({left:0,top:15,width:604,height:214}).png().toBuffer()
   return {input:buffer,top:i*214,left:side*604}
  })))
  await sharp({create:{width:1812,height:214*group.length,channels:3,background:'white'}}).composite(rows).jpeg({quality:95}).toFile(dir+'/set'+(1+j/5)+'.jpg')
 }
 assert.deepEqual(issues,[])
}finally{await browser.close()}
