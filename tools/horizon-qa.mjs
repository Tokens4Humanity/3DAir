// Render the application shader with a controlled depth step. At 83 km
// in a dense atmosphere the ridge should disappear into the same sky as
// the next pixel. The solar disc is separately occluded by real geometry.
import {flightBrowser,local,qaFolder} from './flight-browser.mjs'
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
const out=qaFolder+'/horizon'
await mkdir(out,{recursive:true})
const browser=await flightBrowser()
const results=[]
try{
 const page=await browser.newPage({viewport:{width:640,height:480}})
 const url=local+'atmosphere-fixture'
 await page.route(url,r=>r.fulfill({contentType:'text/html',body:
  '<body style="margin:0"><canvas width="640" height="480"></canvas></body>'}))
 await page.goto(url)
 await page.evaluate(async()=>{
  const {default:sky}=await import('/src/sky.glsl?raw')
  const {groundShader}=await import('/src/ground-shader.js')
  const {waterShader}=await import('/src/water-shader.js')
  const gl=document.querySelector('canvas').getContext('webgl2',{preserveDrawingBuffer:true})
  const program=gl.createProgram()
  const attach=(type,body)=>{
   const shader=gl.createShader(type)
   gl.shaderSource(shader,'#version 300 es\n'+body)
   gl.compileShader(shader)
   if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader))
   gl.attachShader(program,shader)
  }
  attach(gl.VERTEX_SHADER,'out vec2 v_textureCoordinates;void main(){vec2 uv=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.);gl_Position=vec4(uv*2.-1.,0.,1.);v_textureCoordinates=uv;}')
  attach(gl.FRAGMENT_SHADER,sky.replace('// SHARED_WATER',waterShader).replace('// SHARED_GROUND',groundShader))
  gl.linkProgram(program)
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))
  gl.useProgram(program)
  const uniform=name=>gl.getUniformLocation(program,name)
  const texture=(slot,name,data)=>{
   gl.activeTexture(gl.TEXTURE0+slot)
   gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,data.length/4,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(data))
   for(const filter of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,filter,gl.NEAREST)
   gl.uniform1i(uniform(name),slot)
  }
  texture(0,'colorTexture',[83,88,91,0])
  texture(1,'depthTexture',[251,0,0,0,255,0,0,0])
  gl.uniform3f(uniform('eastEye'),1,0,0)
  gl.uniform3f(uniform('northEye'),0,0,-1)
  gl.uniform3f(uniform('upEye'),0,1,0)
  gl.uniform2f(uniform('tanHalf'),.12,.09)
  gl.uniform1f(uniform('logFar'),Math.log2(100001))
  gl.uniform1f(uniform('viewportHeight'),480)
  gl.uniform1f(uniform('flightHeight'),.25)
  gl.uniform1f(uniform('visibilityKm'),24)
  window.probe=angle=>{
   gl.uniform3f(uniform('lightDir'),0,Math.cos(angle),Math.sin(angle))
   gl.drawArrays(gl.TRIANGLES,0,3)
   const pixels=new Uint8Array(2*480*4)
   gl.readPixels(319,0,2,480,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
   let gap=0,step=0
   for(let y=185;y<348;y++)for(let k=0;k<3;k++){
    const i=y*8+k
    gap=Math.max(gap,Math.abs(pixels[i]-pixels[i+4]))
    step=Math.max(step,Math.abs(pixels[i+4]-pixels[i+12]))
   }
   return {angle,gap,step,gl:gl.getError(),light:pixels[346*8+6]}
  }
 })
 for(const [name,angle] of [['day',.73],['sunset',.17],['night',-.38]]){
  const result=await page.evaluate(a=>probe(a),angle)
  results.push({name,...result})
  console.log(name,result)
  await page.screenshot({path:out+'/'+name+'.png'})
 }
 assert.ok(results[0].light>150&&results[2].light<115)
 for(const r of results){
  assert.equal(r.gl,0)
  assert.ok(r.gap<=4&&r.step<=4,r.name+' horizon discontinuity')
 }
}finally{
 await browser.close()
 await writeFile(out+'/result.json',JSON.stringify(results,null,2))
}
