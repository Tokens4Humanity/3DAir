import {BufferAttribute,BufferGeometry,Mesh} from 'three'
import {patchGrid} from './topography.js'

// Temporary quadrants borrow their parent's material and texture. Only
// keep geometry used in the current union of the two camera selections.
export class GroundPatches{
 constructor(){
  this.main=new Map()
  this.globe=new Map()
  this.meshes=new Map()
  this.bytes=0
 }
 set(main,globe){
  this.main=main
  this.globe=globe
  for(const [region,{base,mesh,bytes}] of this.meshes){
   if(main.get(base)?.includes(region)||globe.get(base)?.includes(region))continue
   mesh.removeFromParent()
   mesh.geometry.dispose()
   this.meshes.delete(region)
   this.bytes-=bytes
  }
 }
 draw(scene,base,item,overhead){
  const regions=(overhead?this.globe:this.main).get(base)
  if(!regions){scene.add(item.mesh);return}
  for(const region of regions){
   if(!this.meshes.has(region)){
    const {positions,uv,indices,center,slope}=patchGrid(base,region,item)
    const geometry=new BufferGeometry()
    geometry.setAttribute('position',new BufferAttribute(positions,3))
    geometry.setAttribute('uv',new BufferAttribute(uv,2))
    geometry.setAttribute('slope',new BufferAttribute(slope,2,true))
    geometry.setIndex(new BufferAttribute(indices,1))
    const mesh=new Mesh(geometry,item.mesh.material)
    mesh.position.copy(center)
    mesh.updateMatrix()
    mesh.matrixAutoUpdate=false
    mesh.frustumCulled=false
    const bytes=2*(positions.byteLength+uv.byteLength+indices.byteLength+slope.byteLength)
    this.meshes.set(region,{base,mesh,bytes})
    this.bytes+=bytes
   }
   scene.add(this.meshes.get(region).mesh)
  }
 }
 dispose(){this.set(new Map(),new Map())}
}
