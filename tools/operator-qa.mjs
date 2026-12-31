// Inspect the actual livery through the library camera. Project the centre
// of the operator marking from UV space onto the fuselage for a close-up.
import {chromium} from 'playwright'
import sharp from 'sharp'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
const dir='.local/qa/operator'
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
const errors=[]
try{
 const page=await browser.newPage({viewport:{width:1376,height:774},reducedMotion:'reduce'})
 page.on('pageerror',e=>errors.push(e.message.split('?')[0]))
 page.on('console',e=>{if(/Shader Error|VALIDATE_STATUS|GL_INVALID/i.test(e.text()))errors.push(e.text().slice(0,120))})
 const wait=n=>page.waitForTimeout(n)
 const ink=async path=>{
  const png=await page.screenshot(path?{path}:undefined)
  const pixels=await sharp(png).extract({left:572,top:344,width:219,height:74}).greyscale().raw().toBuffer()
  return pixels.reduce((sum,c)=>sum+Number(c<100),0)
 }
 const variants=[
  ['e170/DAL','N878RW','RPA',470,903],
  ['e75l-delta','N210JQ','RPA',472,901],
  ['crj900-dal-rb','N906XJ','EDV',232,295],
  ['crj900-dal-rb','N162PQ','SKW',232,295]
 ]
 for(const [model,reg,operator,x,y] of variants){
  const q=new URLSearchParams({model,reg,operator,a:-90,e:0})
  const url='http://127.0.0.1:5183/fleet.html?'
  await page.goto(url+q)
  await page.locator('#aircraft[data-ready="'+model+'"]').waitFor()
  await wait(480)
  const data=await page.evaluate(([x,y])=>{
   const a=window.hangarQA.air
   let hit=null
   a.body.traverse(node=>{
    if(hit||!node.isMesh)return
    const img=node.material.map?.image
    if(!img?.getContext||img.width!==2048)return
    const geo=node.geometry,uv=geo.attributes.uv,v=geo.attributes.position
    if(!uv||!v)return
    const index=i=>geo.index?geo.index.getX(i):i
    // The compressed fixtures store integer UVs with a glTF texture transform.
    const tx=node.material.map.matrix.elements
    const u=x/img.width,w=y/img.height
    for(let i=0;i<(geo.index?.count||v.count);i+=3){
     const t=[index(i),index(i+1),index(i+2)]
     const [a0,b,c]=t.map(k=>{
      const s=uv.getX(k),v=uv.getY(k)
      return [tx[0]*s+tx[3]*v+tx[6],tx[1]*s+tx[4]*v+tx[7]]
     })
     const den=(b[1]-c[1])*(a0[0]-c[0])+(c[0]-b[0])*(a0[1]-c[1])
     if(Math.abs(den)<1e-14)continue
     const A=((b[1]-c[1])*(u-c[0])+(c[0]-b[0])*(w-c[1]))/den
     const B=((c[1]-a0[1])*(u-c[0])+(a0[0]-c[0])*(w-c[1]))/den
     const C=1-A-B
     if(Math.min(A,B,C)<0)continue
     const p=node.position.clone().set(0,0,0)
     t.forEach((j,k)=>p.addScaledVector(node.position.clone().fromBufferAttribute(v,j),[A,B,C][k]))
     node.localToWorld(p)
     p.project(a.camera)
     hit=[(p.x+1)*innerWidth/2,(1-p.y)*innerHeight/2]
     break
    }
   })
   return {hit,reg:a.lettered,operator:new URLSearchParams(location.search).get('operator')}
  },[x,y])
  console.log(model,data)
  assert.ok(data.reg)
  assert.equal(data.operator,operator)
  assert.ok(data.hit)
  await page.mouse.dblclick(...data.hit)
  await wait(390)
  await page.mouse.move(688,387)
  await page.mouse.wheel(0,-670)
  await wait(520)
  const stem=dir+'/'+reg
  const painted=await ink(stem+'.png')
  assert.ok(painted>250,reg+' missing text, '+painted+' pixels')
  await page.locator('#paint').click()
  await wait(340)
  assert.ok(await ink(stem+'-factory.png')<10,reg+' letters visible on base finish')
  await page.locator('#paint').click()
  await wait(340)
  assert.ok(await ink()>painted*.9,reg+' lettering did not return')
  const saved=new URL(page.url())
  assert.equal(saved.searchParams.get('operator'),operator)
  saved.searchParams.delete('operator')
  await page.goto(saved.href)
  await page.locator('#aircraft[data-ready="'+model+'"]').waitFor()
  await wait(320)
  assert.ok(await ink(stem+'-blank.png')<10,reg+' letters visible with no operator')
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
