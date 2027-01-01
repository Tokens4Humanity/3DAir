import {
 LinearMipmapLinearFilter,Mesh,OrthographicCamera,PlaneGeometry,ShaderMaterial,Vector3,WebGLRenderTarget
} from 'three'

// The footprint archive stops at z14. Reuse the sharper, already visible
// orthophotos underneath the roof without fetching or reading back pixels.
export function prepareRoofs(selected,lookup){
 const byBase=new Map()
 for(const tile of selected){
  if(tile.base||tile.z<=14)continue
  let base=tile
  while(base.z>14)base=base.parent
  if(!byBase.has(base))byBase.set(base,[])
  byBase.get(base).push(tile)
 }
 const result=new Map()
 for(const building of selected){
  if(building.tree)continue
  const base=building.base,children=byBase.get(base)
  if(!children||!lookup(base)?.map)continue
  const pieces=[]
  let size=0
  for(const tile of [base,...children.sort((a,b)=>a.z-b.z)]){
   const {map,crop}=lookup(tile)
   const scale=2**(tile.z-base.z)
   const rect=[tile.x/scale-base.x,tile.y/scale-base.y,1/scale]
   pieces.push({map,crop,rect})
   size=Math.max(size,map.image.width*scale)
  }
  result.set(building,{pieces,size:Math.min(size,2048)})
 }
 return result
}

export class RoofAtlas{
 constructor(){
  this.targets=new Map()
  this.bytes=0
  this.camera=new OrthographicCamera()
  this.quad=new Mesh(new PlaneGeometry(2,2),new ShaderMaterial({
   uniforms:{source:{value:null},rect:{value:new Vector3()},crop:{value:new Vector3()}},
   vertexShader:`
    uniform vec3 rect,crop;
    varying vec2 st;
    void main(){
     st=uv*crop.z+crop.xy;
     gl_Position=vec4(2.*(uv*rect.z+rect.xy)-1.,0.,1.);
    }`,
   fragmentShader:`
    uniform sampler2D source;
    varying vec2 st;
    void main(){gl_FragColor=texture2D(source,st);}
   `,depthTest:false,depthWrite:false,toneMapped:false
  }))
  this.quad.frustumCulled=false
 }
 drop(tile,target){
  this.targets.delete(tile)
  this.bytes-=target.width**2*16/3
  target.dispose()
 }
 update(renderer,plans,city){
  for(const [tile,target] of this.targets)if(!plans.has(tile))this.drop(tile,target)
  const previous=renderer.getRenderTarget(),clear=renderer.autoClear
  let remaining=2
  try{
   renderer.autoClear=false
   for(const [tile,{size,pieces}] of plans){
    const ids=pieces.map(p=>p.map.id).join('/')
    let target=this.targets.get(tile)
    if(target?.userData.ids!==ids&&remaining>0){
     remaining--
     if(target&&target.width!==size){this.drop(tile,target);target=null}
     if(!target){
      target=new WebGLRenderTarget(size,size,{depthBuffer:false,generateMipmaps:true,
       minFilter:LinearMipmapLinearFilter,anisotropy:6})
      this.targets.set(tile,target)
      this.bytes+=size**2*16/3
     }
     const u=this.quad.material.uniforms
     renderer.setRenderTarget(target)
     for(const p of pieces){
      target.texture.generateMipmaps=p===pieces.at(-1)
      u.source.value=p.map
      u.rect.value.fromArray(p.rect)
      u.crop.value.copy(p.crop)
      renderer.render(this.quad,this.camera)
     }
     target.userData={ids}
     u.source.value=null
    }
    if(target){
     const item=city.get(tile)
     item.uniforms.ortho.value=target.texture
     item.crop.set(0,0,1)
    }
   }
  }finally{
   renderer.setRenderTarget(previous)
   renderer.autoClear=clear
  }
  this.pending=remaining===0
 }
 dispose(){
  for(const [tile,target] of this.targets)this.drop(tile,target)
  this.quad.material.dispose()
  this.quad.geometry.dispose()
 }
}
