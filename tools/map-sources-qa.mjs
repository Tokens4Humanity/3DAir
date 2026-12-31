// Verify the visible map, regional zoom limits and attribution independently
// of the flight renderer. No traffic history or map tiles are saved.
import {flightBrowser,local,qaFolder} from './flight-browser.mjs'
import {trafficFixture} from './flight-fixtures.mjs'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const dir=qaFolder+'/map'
await mkdir(dir,{recursive:true})
const browser=await flightBrowser()
try{
 const page=await browser.newPage({viewport:{width:1280,height:720}})
 const report=[],errors=[]
 page.on('pageerror',()=>errors.push('map error'))
 await page.route('**/api/traffic*',r=>r.fulfill({json:trafficFixture()}))
 const allowed=new Set(['tiles.mapterhorn.com','basemap.nationalmap.gov','maps.nj.gov','raster.geosampa.prefeitura.sp.gov.br','pgeo3.rio.rj.gov.br'])
 const hosts=new Set()
 let requests=0
 await page.route(/^https:[/][/]/,r=>{
  const u=new URL(r.request().url())
  hosts.add(u.hostname)
  if(!allowed.has(u.hostname)){errors.push(u.hostname);return r.abort()}
  requests++
  return r.continue()
 })
 await page.goto(local,{waitUntil:'domcontentloaded'})
 await page.waitForFunction(()=>window.airQA?.atlas.visible().length>4)
 assert.deepEqual(errors,[])
 const settle=()=>page.waitForFunction(()=>{
  const layer=Object.values(airQA.atlas.map._layers).find(l=>l.canvas?.classList.contains('sat'))
  return layer?.settled&&layer.running.size===0&&!layer.plans.size
 },null,{timeout:45000})
 for(const [name,lat,lon,zoom,source] of [
  ['home',40.67,-73.82,8.55,'Mapterhorn'],
  ['manhattan',40.751,-73.98,15,'USGS'],
  ['newark',40.704,-74.159,17,'NJ'],
  ['zurich',47.374,8.542,16,'Mapterhorn'],
  ['sao-paulo',-23.55,-46.63,17,'GeoSampa'],
  ['santos-dumont',-22.91,-43.163,16,'PCRJ'],
  ['recife',-8.05,-34.9,17,'Mapterhorn'],
  ['date-line',-16.46,179.994,10,'Mapterhorn']
 ]){
  if(process.argv.length>2&&!process.argv.slice(2).includes(name))continue
  if(name==='newark')await page.setViewportSize({width:320,height:568})
  if(name==='zurich'||name==='santos-dumont')await page.setViewportSize({width:990,height:710})
  await page.evaluate(p=>airQA.atlas.locate(...p),[lat,lon,zoom])
  await settle()
  await page.waitForTimeout(360)
  const detail=await page.evaluate(name=>{
   const footer=document.getElementById('sources')
   const r=footer.getBoundingClientRect()
   const canvas=document.querySelector('canvas.sat'),ctx=canvas.getContext('2d')
   let empty=0,total=0
   for(let y=8;y<canvas.height;y+=37)for(let x=8;x<canvas.width;x+=39){
    const [a,b,c]=ctx.getImageData(x,y,1,1).data
    if(Math.abs(a-17)+Math.abs(b-45)+Math.abs(c-72)<4||a+b+c<4)empty++
    total++
   }
   let bright=0
   if(name==='santos-dumont'){
    // The 2024 survey cuts across this strip of open water. A hard
    // JPEG edge used to leave hundreds of white pixels in the bay.
    const rgba=ctx.getImageData(625,130,83,190).data
    for(let i=0;i<rgba.length;i+=4)if(rgba[i]+rgba[i+1]+rgba[i+2]>450)bright++
   }
   return {bright,credits:footer.innerText,visible:r.left>=-.1&&r.right<=innerWidth+.1&&r.bottom<=innerHeight+.1,
    empty:empty/total}
  },name)
  report.push({name,...detail,requests})
  console.log(name,requests,'requests, empty fraction',detail.empty.toFixed(3))
  await page.screenshot({path:dir+'/'+name+'.png'})
  assert.ok(requests>0,'no imagery requests observed')
  assert.ok(detail.credits.includes(source)&&detail.visible)
  assert.ok(detail.bright<40,'bright survey margin offshore')
  assert.ok(detail.empty<.08,name+' appears blank')
  const count=requests
  await page.waitForTimeout(480)
  assert.equal(requests,count)
  requests=0
 }
 assert.deepEqual(errors,[])
 await writeFile(dir+'/results.json',JSON.stringify({report,hosts:[...hosts]},null,1))
}finally{await browser.close()}
