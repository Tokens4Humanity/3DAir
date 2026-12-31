// The same 96³ scalar field is supported on both paths. Keep one tightly
// packed PNG on disk and turn the slices into a native trilinear texture
// on WebGL2. A compatibility renderer samples the padded atlas directly.
export function cloudTexture(C,scene,shader){
 const url='/sky/volume.png'
 const useVolume=!!(C.Texture3D&&scene.context.webgl2)&&!(import.meta.env.DEV&&new URLSearchParams(location.search).get('volume')==='atlas')
 if(!useVolume)return {shader,mode:'atlas',uniforms:{volumeAtlas:url}}
 const context=scene.context,repeat=C.TextureWrap.REPEAT
 const sampler=new C.Sampler({wrapS:repeat,wrapT:repeat,wrapR:repeat})
 const options={context,sampler,flipY:false}
 let volume=new C.Texture3D({...options,source:{width:1,height:1,depth:1,arrayBufferView:new Uint8Array(4)}})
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
  volume=new C.Texture3D({...options,source:{width:n,height:n,depth:n,arrayBufferView:data}})
  old.destroy()
  result.mode='3d'
 })().catch(()=>{result.mode='error';console.warn('Unable to initialize the native cloud volume.')})
 return result
}
