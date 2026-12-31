import {chromium} from 'playwright'
import fs from 'node:fs/promises'
import assert from 'node:assert/strict'
import sharp from 'sharp'
const dir='.local/qa/'+(process.argv[2]||'pan')
await fs.mkdir(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=metal']})
const issues=[]
try{
 for(const library of [true,false]){
  const page=await browser.newPage({viewport:{width:1360,height:840},reducedMotion:'reduce'})
  page.on('pageerror',e=>issues.push(e.message.slice(0,160)))
  page.on('console',e=>{if(e.type()==='error')issues.push(e.text().split('?')[0].slice(0,120))})
  const key=library?'studio':'flight'
  const click=id=>page.locator('#'+id).click()
  const wait=ms=>page.waitForTimeout(ms)
  await page.goto('http://127.0.0.1:5183/'+(library?'fleet.html?model=a320%2FDAL&a=-90&e=0':'?replay=DAL988&sun=day&t=180&pause=1&view=side'))
  if(library)await page.waitForFunction(()=>document.querySelector('#aircraft').dataset.ready)
  else await page.waitForFunction(()=>window.airQA?.active?.flying&&window.airQA.world?.last?.progress>=1&&document.body.innerText.includes('DAL988'))
  await wait(library?450:1750)
  async function grab(label){
   await wait(library?320:720)
   const image=await page.screenshot({path:dir+'/'+key+'-'+label+'.png'})
   const pixels=await sharp(image).greyscale().raw().toBuffer()
   const pose=await page.evaluate(library=>{
    if(library){const q=new URLSearchParams(location.search)
     return [+q.get('a'),+q.get('e'),+q.get('z')||1,q.get('anchor'),q.get('point')]}
    const world=window.airQA.world
    return [world.target.a,world.target.e,1/world.target.z,world.wheel.point?.toArray(),world.focusPoint?.toArray()]
   },library)
   return {pixels,pose}
  }
  async function pan(dx,dy){
   const sample=library?null:await page.evaluate(()=>{
    const w=window.airQA.world
    return w.aim.toArray()
   })
   await page.mouse.move(660,408)
   await page.keyboard.down('Shift')
   await page.mouse.down()
   await page.mouse.move(660+dx,408+dy,{steps:14})
   await page.mouse.up()
   await page.keyboard.up('Shift')
   if(!library){
    await wait(250)
    const change=await page.evaluate(v=>{
     const {aircraft:a,aim}=window.airQA.world
     const p=aim.clone().fromArray(v)
     p.applyMatrix4(a.pivot.matrixWorld).project(a.camera)
     return [p.x*innerWidth*.5,-p.y*innerHeight*.5]
    },sample)
    console.log('Projected',change)
    assert.ok(Math.hypot(dx-change[0],dy-change[1])<3)
   }
  }
  // Estimate the apparent translation from the actual rendered aircraft.
  function delta(first,last,dx,dy){
   assert.deepEqual(first.pose.slice(0,3),last.pose.slice(0,3))
   let best=Infinity,move
   for(let x=dx-28;x<=dx+28;x+=2)for(let y=dy-28;y<=dy+28;y+=2){
    let diff=0
    for(let i=190;i<666;i+=6)for(let j=340;j<1020;j+=7)diff+=Math.abs(first.pixels[i*1360+j]-last.pixels[(i+y)*1360+j+x])
    if(diff<best){best=diff;move=[x,y]}
   }
   console.log(key,'pointer',[dx,dy],'pixels',move,'zoom',first.pose[2])
   assert.ok(Math.abs(move[0]-dx)<=20&&Math.abs(move[1]-dy)<=18)
  }
  await page.mouse.move(679,434)
  for(let i=0;i<8;i++){await page.mouse.wheel(0,-450);await wait(55)}
  await wait(920)
  const before=await grab('start')
  assert.ok(before.pose[2]>5)
  await pan(132,-72)
  const after=await grab('moved')
  delta(before,after,132,-72)
  assert.ok(after.pose[3])
  if(library)await page.mouse.dblclick(671,421)
  else{await click('view');await click('inspect');await page.mouse.click(623,303)}
  await wait(620)
  const locked=await grab('lock')
  assert.ok(locked.pose[4])
  await pan(-110,92)
  const slid=await grab('slid')
  delta(locked,slid,-110,92)
  if(library)await page.keyboard.press('Home')
  else {await click('view');await click('inspect')}
  await wait(800)
  const clean=await grab('whole')
  assert.ok(!clean.pose[3]&&!clean.pose[4]&&clean.pose[2]<=1)
  await page.close()
 }
 assert.deepEqual(issues,[])
}finally{await browser.close()}
