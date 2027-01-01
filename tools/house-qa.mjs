// Run against npm run dev. The real aircraft renderer and library are used.
// The test has no traffic dependency and makes no live model requests.
import {chromium} from 'playwright'
import {readFile,mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {hangarIndex} from '../src/hangar-index.js'
import {diff} from '../src/motion.js'

const base='http://127.0.0.1:5183/'
const out='.local/qa/house'
await mkdir(out,{recursive:true})
const data=async name=>JSON.parse(await readFile('public/data/'+name+'.json'))
const frames=hangarIndex(await data('catalog'),await data('detail'))
const variants=frames.flatMap(f=>f.variants.filter(v=>v.house))
const errors=[]
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=metal','--mute-audio']})
try{
 const page=await browser.newPage({viewport:{width:1536,height:864},deviceScaleFactor:2.5,reducedMotion:'reduce'})
 page.on('pageerror',err=>errors.push(err.message.slice(0,200)))
 page.on('console',m=>{if(/Shader Error|INVALID_OPERATION|WebGL.*lost/i.test(m.text()))errors.push(m.text().slice(-300))})
 page.on('request',req=>{if(new URL(req.url()).pathname.startsWith('/api/'))errors.push('unexpected API request')})
 const shot=async label=>{
  await page.locator('#aircraft[data-ready]').waitFor()
  await page.waitForTimeout(210)
  await page.screenshot({path:out+'/'+label+'.png'})
 }
 const ready=async id=>page.waitForFunction(id=>!document.querySelector('#info').disabled&&
  new URLSearchParams(location.search).get('model')===id,id,{timeout:15000})
 const click=id=>page.locator('#'+id).click()
 const param=k=>new URL(page.url()).searchParams.get(k)
 const view=()=>page.evaluate(()=>window.hangarQA.view)
 await page.goto(base+'fleet.html?model=e170-3dair&reg=N818MD&a=-58&e=11')
 await ready('e170-3dair')
 assert.equal(await page.locator('#airline').textContent(),'3DAir livery')
 await shot('e170')
 await click('paint')
 assert.equal(await page.locator('#paint').getAttribute('aria-pressed'),'false')
 assert.equal(param('base'),'1')
 await shot('base')
 await page.reload()
 await ready('e170-3dair')
 assert.equal(await page.locator('#airline').textContent(),'Base finish')
 await page.keyboard.press('p')
 assert.equal(param('base'),null)
 await click('info')
 assert.match(await page.locator('#stock').textContent(),/3DAir.*N818MD/)
 await shot('details')
 await click('dismiss')
 await page.locator('#aircraft').focus()
 for(const [key,dx,dy] of [['Right',88,0],['Left',-88,0],['Up',0,-70],['Down',0,70]]){
  const before=await view()
  await page.mouse.move(755,430)
  await page.mouse.down()
  await page.mouse.move(755+dx,430+dy,{steps:10})
  await page.mouse.up()
  const after=await view()
  assert.equal(Math.sign(diff(before.angle,after.angle)),Math.sign(dx),key)
  assert.equal(Math.sign(after.elevation-before.elevation),Math.sign(dy),key)
  await page.keyboard.press('Arrow'+key)
  const keyboard=await view()
  assert.equal(Math.sign(diff(after.angle,keyboard.angle)),Math.sign(dx),key)
  assert.equal(Math.sign(keyboard.elevation-after.elevation),Math.sign(dy),key)
  await shot('orbit-'+key)
 }
 await page.keyboard.press('d')
 await shot('night')
 await page.keyboard.press('d')
 await click('choose')
 await page.fill('#filter','A380')
 await page.keyboard.press('Enter')
 await ready('hd-a388-3dair')
 await click('side')
 await shot('a380')
 await click('coat')
 await page.fill('#filter','British Airways')
 await page.keyboard.press('Enter')
 await ready('a388-british-airways')
 assert.equal(await page.evaluate(()=>!!hangarQA.air.house),false)
 await shot('matched')
 await click('coat')
 await page.fill('#filter','3DAir livery')
 await shot('picker')
 await page.keyboard.press('Enter')
 await ready('hd-a388-3dair')
 assert.equal(await page.evaluate(()=>!!hangarQA.air.house),true)
 await page.goto(base+'fleet.html?model=hd-a320-3dair&a=-54&e=13')
 await ready('hd-a320-3dair')
 await shot('a320')
 // A missing texture must still show the exact aircraft, indicate which
 // finish loaded and allow the base switch to work in both directions.
 await page.route('**/paint/b764/UAL.webp',route=>route.fulfill({status:404}))
 await page.goto(base+'fleet.html?model=b764%2FUAL&reg=N76065&a=-57&e=10')
 await ready('b764-3dair')
 const notice=()=>page.locator('#standIn').textContent()
 assert.match(await notice(),/Paint file unavailable.*3DAir/)
 assert.equal(param('reg'),'N76065')
 await shot('missing')
 await click('paint')
 assert.match(await notice(),/Showing base finish/)
 assert.equal(param('base'),'1')
 await click('paint')
 assert.match(await notice(),/Showing the 3DAir livery/)
 assert.equal(param('base'),null)
 assert.deepEqual(errors,[])
 console.log('Library passed at 3840 × 2160 including four orbit drags, keys, base, reload, night and airline switching.')
 if(!process.argv.includes('--ui-only')){
  await page.goto(base+'tests/inspect.html')
  await page.waitForFunction(()=>window.inspectAircraft)
  for(const entry of variants){
   const ok=await page.evaluate(async v=>{
    const a=window.inspectAircraft
    const f={type:v.type,reg:'N828MD',heading:0,track:0,rate:0,roll:0,gs:315}
    await a.load(f,v)
    a.resize(720,320,1)
    const offset=a.pivot.position.clone().set(-1.23,.14,-.38).multiplyScalar(a.span)
    const render=on=>{
     a.toggle(on)
     a.draw(f,offset,27,1900,null,0)
     return a.canvas.toDataURL()
    }
    const applied=render(true)
    if(!a.house||!a.hasPaint||!a.painted||a.renderer.info.render.triangles<50)return 'no paint'
    const plain=render(false)
    if(a.painted||plain===applied)return 'no base'
    if(render(true)!==applied)return 'different after restoring'
    return 'ok'
   },entry)
   assert.equal(ok,'ok',entry.id+': '+ok)
   assert.deepEqual(errors,[])
  }
  console.log(variants.length+' exteriors all render, change when switched off and restore on demand.')
 }
}finally{await browser.close()}
