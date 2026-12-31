// Test actual coverage before the sky and aircraft are composited. Render
// a binary mask of clear depth. No source imagery enters the readback.
export function measureGround(page,fraction=1){
 return page.evaluate(fraction=>{
  const w=airQA.world,s=w.scene,r=s.renderer
  const {width,depthTexture}=s.ground,previous=r.getRenderTarget()
  const height=Math.floor(s.ground.height*fraction)
  const mask=s.main.clone()
  mask.material=new s.main.material.constructor({vertexShader:s.main.material.vertexShader,glslVersion:s.main.material.glslVersion,depthTest:false,depthWrite:false})
  mask.material.uniforms={field:{value:depthTexture}}
  mask.material.fragmentShader=`precision highp float;
   uniform highp sampler2D field;
   out vec4 color;
   void main(){
    float z=texelFetch(field,ivec2(gl_FragCoord.xy),0).x;
    color=vec4(step(1.,z),0.,1.,1.);
   }`
  const output=(s.inset??s.ground).clone()
  output.samples=0
  output.depthTexture=null
  output.depthBuffer=false
  output.setSize(width,height)
  output.texture.generateMipmaps=false
  try{
   r.setRenderTarget(output)
   r.render(mask,s.camera)
   const pixels=new Uint8Array(width*height*4)
   r.readRenderTargetPixels(output,0,0,width,height,pixels)
   let sky=0,longest=0,run=0,read=0
   for(let i=0;i<pixels.length;i+=4){
    if(pixels[i+2]===255)read++
    if(pixels[i]){sky++;longest=Math.max(longest,++run)}
    else run=0
   }
   if(read!==width*height)throw Error('Depth mask did not cover the viewport')
   const detail=w.surface.selection.filter(t=>t.z>=12).length
   const partial=w.surface.partial.main.size
   return {sky,longest,selected:w.surface.selection.length,detail,partial,gl:r.getContext().getError()}
  }finally{
   r.setRenderTarget(previous)
   output.dispose()
   mask.material.dispose()
  }
 },fraction)
}
