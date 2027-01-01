import {
 BufferGeometry,DepthTexture,Float32BufferAttribute,GLSL3,LinearMipmapLinearFilter,
 Matrix3,Mesh,OrthographicCamera,RawShaderMaterial,Vector2,Vector3,Vector4,WebGLRenderTarget
} from 'three'

// Match the *rendered* lens rather than assuming a desktop field of view.
// Sky math uses east, north, up. The aircraft axes are east, up, south.
export function rayUniforms({eye,right,up,direction,fovy,aspect,camera},pixels,altitude){
 const half=Math.tan(.5*fovy),inverse=camera.matrixWorldInverse
 return {eyeKm:eye.clone().multiplyScalar(.001),
  eyeToEarth:new Matrix3().set(right.x,up.x,-direction.x,right.y,up.y,-direction.y,right.z,up.z,-direction.z),
  eastEye:new Vector3(1,0,0).transformDirection(inverse),
  northEye:new Vector3(0,0,-1).transformDirection(inverse),
  upEye:new Vector3(0,1,0).transformDirection(inverse),
  tanHalf:new Vector2(half*aspect,half),viewportHeight:pixels,
  logFar:Math.log2(1+camera.far),heightKm:(altitude+camera.position.y)*.001}
}

function target(width,height,samples=1,mips=false){
 return new WebGLRenderTarget(width,height,{
  samples:samples>1?samples:0,depthTexture:new DepthTexture(width,height),
  ...(mips?{generateMipmaps:true,minFilter:LinearMipmapLinearFilter}:{})
 })
}
function screen(shader,overhead){
 const geometry=new BufferGeometry()
 geometry.setAttribute('position',new Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3))
 const material=new RawShaderMaterial({
  glslVersion:GLSL3,depthTest:false,depthWrite:false,toneMapped:false,
  defines:overhead?{OVERHEAD:1}:{},
  vertexShader:`precision highp float;
   in vec3 position;
   out vec2 v_textureCoordinates;
   void main(){
    v_textureCoordinates=position.xy*.5+.5;
    gl_Position=vec4(position,1.);
   }`,
  fragmentShader:shader
 })
 const mesh=new Mesh(geometry,material)
 mesh.frustumCulled=false
 return mesh
}

// The sole WebGL context belongs to Aircraft. Ground and sky, exterior
// and north-up circle are submitted in that order. The exterior keeps its
// short-range linear depth buffer, independent of scenery log depth.
export class EarthRenderer{
 constructor(renderer,atmo){
  this.renderer=renderer
  this.canvas=renderer.domElement
  this.atmo=atmo
  this.camera=new OrthographicCamera()
  this.main=screen(atmo.shader,false)
  this.circle=screen(atmo.shader,true)
  this.previous=new Vector4()
  this.draws=0
 }
 get drawingBufferWidth(){return this.canvas.width}
 get drawingBufferHeight(){return this.canvas.height}
 resize(samples){
  const {width,height}=this.canvas
  if(!width||!height||this.msaaSamples===samples&&this.ground?.width===width&&this.ground.height===height)return
  this.msaaSamples=samples
  this.ground?.dispose()
  this.ground=target(width,height,samples)
 }
 compose(screen,buffer,rays,shift){
  const uniforms=screen.material.uniforms
  const set=(key,value)=>{
   if(!uniforms[key])uniforms[key]={value}
   else uniforms[key].value=value
  }
  for(const [key,get] of Object.entries(this.atmo.uniforms))set(key,get())
  for(const [key,value] of Object.entries(rays))set(key,value)
  set('colorTexture',buffer.texture)
  set('depthTexture',buffer.depthTexture)
  if(shift)set('shift',shift)
  this.renderer.render(screen,this.camera)
 }
 draw(surface,view,overview,altitude,aircraft){
  const {renderer:r,ground,atmo}=this
  const previous=r.getRenderTarget(),auto=r.autoClear
  r.getViewport(this.previous)
  try{
   r.autoClear=false
   if(view){
    r.setRenderTarget(ground)
    r.clear()
    surface.render(r,view,false,atmo.light)
   }
   r.setRenderTarget(null)
   r.clear()
   if(view){
    this.compose(this.main,ground,rayUniforms(view,ground.height,altitude))
    r.clearDepth()
    aircraft()
   }
   if(overview?.active&&overview.viewport){
    // Keep an optional camera failure out of the primary flight loop.
    // The outer finally restores the full viewport and previous target.
    try{this.drawInset(surface,overview,altitude)}
    catch{
     this.inset?.dispose()
     this.inset=null
     overview.fail()
    }
   }
   this.draws++
  }finally{
   r.setViewport(this.previous)
   r.setRenderTarget(previous)
   r.autoClear=auto
  }
 }
 drawInset(surface,o,altitude){
  const {renderer:r,atmo}=this
  if(o.redraw||!this.inset){
   this.inset??=target(896,896,1,true)
   r.setRenderTarget(this.inset)
   r.clear()
   surface.render(r,o.view,true,atmo.light)
   this.rays=rayUniforms(o.view,this.inset.height,altitude)
   o.commit()
  }
  r.setRenderTarget(null)
  r.setViewport(o.viewport)
  this.compose(this.circle,this.inset,this.rays,o.shift)
 }
 release(){
  this.ground?.dispose();this.ground=null
  this.inset?.dispose();this.inset=null
 }
 dispose(){
  this.release()
  for(const mesh of [this.main,this.circle]){
   mesh.material.dispose()
   mesh.geometry.dispose()
  }
 }
}
