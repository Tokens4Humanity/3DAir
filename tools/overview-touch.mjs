// Touch input in Chrome at compact phone sizes, using recorded positions.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {flightBrowser,local,qaFolder} from './flight-browser.mjs'
const dir=qaFolder+'/touch-overhead/'
await mkdir(dir,{recursive:true})
const browser=await flightBrowser()
const issues=[]
try{
 const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true})
 page.on('pageerror',e=>issues.push(e.message.split('?')[0].slice(0,104)))
 page.on('console',e=>{if(/GL_INVALID|overhead view unavailable|rendering interrupted|Shader Error|heading symbol/i.test(e.text()))issues.push(e.text().split('?')[0].slice(0,120))})
 const el=id=>page.locator('#'+id)
 const hold=ms=>page.waitForTimeout(ms)
 const tap=async id=>{await el(id).tap();await hold(175)}
 const shot=async label=>{await hold(275);await page.screenshot({path:dir+label+'.png'})}
 const show=()=>page.waitForFunction(()=>airQA.world.overview.active&&airQA.world.overview.selected>0&&airQA.world.overview.marker.captures>0)
 await page.goto(local+'?replay=RPA5753&t=132&pause=1&sun=day',{waitUntil:'domcontentloaded'})
 await page.waitForFunction(()=>window.airQA?.active?.flying&&airQA.world?.last?.progress===1)
 await show()
 for(const [width,height] of [[390,844],[320,568],[844,390]]){
  await page.setViewportSize({width,height})
  await hold(650)
  const info=await el('card').boundingBox()
  assert.ok(info.y>height/2,'Flight card covers the plane at '+width)
  await shot(width+'-open')
  await tap('dismissOverview')
  await el('restoreOverview').waitFor()
  await shot(width+'-restore')
  assert.ok(await el('lookAround').isHidden())
  await tap('restoreOverview')
  await show()
  await tap('sizeOverview')
  await page.locator('#overview.large').waitFor()
  await tap('lookAround')
  await page.waitForFunction(()=>airQA.world.cam.e>87.5)
  await shot(width+'-above')
  const box=await el('lookAround').boundingBox()
  if(width<651)assert.ok(box.y+box.height<info.y,'The two controls overlap')
  await page.touchscreen.tap(box.x+box.width*.84,box.y+box.height*.52)
  await page.waitForFunction(()=>airQA.world.cam.e<13&&Math.abs(Math.atan2(-airQA.world.camera.position.x,airQA.world.camera.position.z)-Math.PI/2)<.15)
  await shot(width+'-east')
  await tap('sizeOverview')
  await show()
  assert.equal(await el('sizeOverview').getAttribute('aria-pressed'),'false')
  assert.equal(await page.evaluate(()=>airQA.world.scene.canvas.getContext('webgl2').getError()),0)
  console.log(width,height,'Close, restore, enlarge, top, east and shrink passed')
 }
 await page.setViewportSize({width:390,height:844})
 await tap('layers')
 await tap('paint')
 await tap('layers')
 await show()
 await page.waitForFunction(()=>airQA.world.overview.marker.paint===false)
 await shot('base')
 await tap('layers')
 await tap('paint')
 await tap('layers')
 await show()
 await page.waitForFunction(()=>airQA.world.overview.marker.paint)
 await shot('livery')
 assert.deepEqual(issues,[])
 console.log('Touch and aircraft paint checks passed')
}finally{await browser.close()}
