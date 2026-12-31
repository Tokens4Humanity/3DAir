import {Data3DTexture,LinearFilter,RepeatWrapping,TextureLoader} from 'three'
// The same 96³ scalar field is supported on both paths. Keep one tightly
// packed PNG on disk and turn the slices into a native trilinear texture
// on WebGL2. A compatibility renderer samples the padded atlas directly.
export function cloudTexture(shader){
 const url='/sky/volume.png'
 if(import.meta.env.DEV&&new URLSearchParams(location.search).get('volume')==='atlas'){
  const result={shader,mode:'initializing'}
  const atlas=new TextureLoader().load(url,()=>result.mode='atlas',undefined,()=>result.mode='error')
  result.uniforms={volumeAtlas:()=>atlas}
  return result
 }
 const texture=(data,n)=>{
  const t=new Data3DTexture(data,n,n,n)
  t.wrapS=t.wrapT=t.wrapR=RepeatWrapping
  t.minFilter=t.magFilter=LinearFilter
  t.needsUpdate=true
  return t
 }
 let volume=texture(new Uint8Array(4),1)
 const result={mode:'initializing',uniforms:{cloudTexture:()=>volume},shader:shader.replace(
  /uniform sampler2D volumeAtlas;[\s\S]*?\n\}/,
  'uniform highp sampler3D cloudTexture;\nvec3 volumeSample(vec3 uvw){return texture(cloudTexture,uvw+vec3(.5/96.)).rgb;}'
 )}
 result.ready=(async()=>{
  const blob=await fetch(url).then(r=>r.blob())
  const atlas=await createImageBitmap(blob,{premultiplyAlpha:'none',colorSpaceConversion:'none'})
  const canvas=document.createElement('canvas')
  canvas.width=atlas.width;canvas.height=atlas.height
  const ctx=canvas.getContext('2d',{alpha:false})
  ctx.drawImage(atlas,0,0)
  const {width,height}=canvas
  const pixels=ctx.getImageData(0,0,width,height).data
  atlas.close();canvas.width=canvas.height=1
  const n=96,data=new Uint8Array(n**3*4)
  for(let z=0;z<n;z++)for(let y=0;y<n;y++){
   const from=((Math.floor(z/12)*98+y+1)*width+(z%12)*98+1)*4
   data.set(pixels.subarray(from,from+n*4),((z*n+y)*n)*4)
  }
  const old=volume
  volume=texture(data,n)
  old.dispose()
  result.mode='3d'
 })().catch(()=>{result.mode='error';console.warn('Unable to initialize the native cloud volume.')})
 return result
}
