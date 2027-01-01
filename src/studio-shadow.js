import * as T from 'three'
import {compileTarget,shadowPasses} from './aircraft-programs.js'

// Orthographic masks taken from the posed exterior. Shearing the projection
// casts the key light onto a horizontal surface without distorting the model.
export function studioShadow(air){
 const {scene,renderer,pivot}=air
 const floor=new T.Group()
 scene.add(floor)
 const ortho=new T.OrthographicCamera(-1,1,1,-1,.01,2)
 const mask=new T.MeshBasicMaterial({side:T.DoubleSide,color:0x000000})
 const blitScene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,0,1)
 const quad=new T.PlaneGeometry(2,2)
 const blur=new T.ShaderMaterial({
  uniforms:{source:{value:null},stepUV:{value:new T.Vector2()}},
  vertexShader:'varying vec2 vUV; void main(){vUV=uv; gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:`varying vec2 vUV;uniform sampler2D source;uniform vec2 stepUV;
   void main(){
    float sum=0.,weight=0.;
    for(int i=-18;i<=18;i++){
     float u=float(i)/18.;
     float g=exp(-4.5*u*u);
     sum+=texture2D(source,vUV+u*stepUV).a*g;weight+=g;
    }
    gl_FragColor=vec4(0.,0.,0.,sum/weight);
   }`
 })
 blitScene.add(new T.Mesh(quad,blur))
 const target=()=>new T.WebGLRenderTarget(768,768,{depthBuffer:false})
 const src=target(),tmp=target()
 const layers=[[.042,.083,.05],[.016,.12,.43]].map(([sigma,opacity,shear])=>{
  const out=target()
  const mat=new T.MeshBasicMaterial({map:out.texture,transparent:true,opacity,depthWrite:false,toneMapped:false})
  const mesh=new T.Mesh(quad,mat)
  mesh.rotation.x=-Math.PI*.5;mesh.renderOrder=-2
  floor.add(mesh)
  return {sigma,opacity,shear,out,mesh}
 })
 let height
 const {silhouette,depth}=shadowPasses(mask)
 function prepareDepth(){
  compileTarget(renderer,src,depth,ortho,scene)
 }
 function prepare(){
  compileTarget(renderer,src,silhouette,ortho,scene,false)
  prepareDepth()
  compileTarget(renderer,src,blitScene,camera,blitScene,false)
 }
 function capture(){
  const span=air.span
  if(!air.body)return
  pivot.updateMatrixWorld(true)
  let bottom=Infinity
  const p=new T.Vector3()
  pivot.traverseVisible(n=>{
   if(!n.isMesh||n.material.userData.decal)return
   const positions=n.geometry.attributes.position
   for(let i=0;i<positions.count;i++){
    p.fromBufferAttribute(positions,i).applyMatrix4(n.matrixWorld)
    bottom=Math.min(bottom,p.y)
   }
  })
  const retracts=air.rig?.motions.some(m=>m.c==='gear')
  const contact=retracts?T.MathUtils.smoothstep(air.rig.state.gear,.43,1):Number(!!air.rig)
  height=bottom-T.MathUtils.lerp(.079,.0007,contact)*span
  floor.position.y=height
  const w=.85*span
  floor.scale.setScalar(w)
  Object.assign(ortho,{left:-w,right:w,top:w,bottom:-w,near:.01,far:2*span})
  ortho.position.set(0,span,0);ortho.up.set(0,0,-1);ortho.lookAt(0,0,0)
  const old=renderer.getRenderTarget()
  const lights=air.rig?.lights.map(l=>[l.n,l.n.visible])||[]
  for(const [n] of lights)n.visible=false
  const {overrideMaterial}=scene
  const previous=renderer.shadowMap.enabled
  renderer.shadowMap.enabled=false;floor.visible=false;scene.overrideMaterial=mask
  try{
   for(const {sigma,shear,out} of layers){
    ortho.updateProjectionMatrix()
    // Camera-space Z is world height minus span.
    const m=ortho.projectionMatrix.elements
    m[8]=shear*.89/w;m[9]=-shear*.47/w
    m[12]=m[8]*(span-height);m[13]=m[9]*(span-height)
    ortho.projectionMatrixInverse.copy(ortho.projectionMatrix).invert()
    renderer.setRenderTarget(src);renderer.render(scene,ortho)
    const radius=3*sigma/1.7*T.MathUtils.lerp(1.35,.78,contact)
    blur.uniforms.source.value=src.texture;blur.uniforms.stepUV.value.set(radius,0)
    renderer.setRenderTarget(tmp);renderer.render(blitScene,camera)
    blur.uniforms.source.value=tmp.texture;blur.uniforms.stepUV.value.set(0,radius)
    renderer.setRenderTarget(out);renderer.render(blitScene,camera)
   }
  }finally{
   renderer.setRenderTarget(old);scene.overrideMaterial=overrideMaterial;renderer.shadowMap.enabled=previous
   for(const [n,on] of lights)n.visible=on
   floor.visible=true
  }
 }
 function update(angle,dark=false){
  const k=T.MathUtils.smoothstep(angle,-.02,.18)
  floor.visible=k>0
  for(const {mesh,opacity} of layers)mesh.material.opacity=opacity*k*(dark?2.45:1)
 }
 return {prepare,prepareDepth,capture,update}
}
