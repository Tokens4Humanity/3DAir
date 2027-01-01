// Only the static glTF 1.0 subset in the pinned FlightGear archive.
// Formats: Khronos glTF 1.0 and KHR_binary_glTF. No external resources,
// shader programs, skins or animation. Keep the original paint image order.
import {Document, NodeIO} from '@gltf-transform/core'
import {prune} from '@gltf-transform/functions'

function embedded(uri) {
 const split=uri.indexOf(',')
 if(!/^data:[^,]*;base64$/.test(uri.slice(0,split)))throw Error('Expected embedded data')
 return Buffer.from(uri.slice(split+1),'base64')
}

function parse(bytes) {
 if(bytes.toString('ascii',0,4)!=='glTF')return [JSON.parse(bytes)]
 if(bytes.readUInt32LE(4)!==1||bytes.readUInt32LE(8)!==bytes.length||bytes.readUInt32LE(16)!==0)
  throw Error('Invalid glTF 1 container')
 const start=20+bytes.readUInt32LE(12)
 return [JSON.parse(bytes.subarray(20,start)),bytes.subarray(start)]
}

function linear(value) {
 return value<=.04045?value/12.92:((value+.055)/1.055)**2.4
}

export async function convertArchive(bytes) {
 const [src,body]=parse(bytes)
 if(!['1.0','1.0.1'].includes(src.asset?.version)||Object.keys(src.animations||{}).length||Object.keys(src.skins||{}).length)throw Error('Expected static glTF 1.0')
 const doc=new Document()
 const buffer=doc.createBuffer()
 const table=(name,create)=>new Map(Object.entries(src[name]||{}).map(([id,value])=>[id,create(value,value.name||id)]))
 const buffers=table('buffers',b=>body??embedded(b.uri))
 const view=id=>{
  const v=src.bufferViews[id], start=v.byteOffset||0
  const data=buffers.get(v.buffer).subarray(start,start+v.byteLength)
  if(data.length!==v.byteLength)throw Error('Incomplete buffer view')
  return data
 }
 const accessors=table('accessors',(a,name)=>{
  const Type={5123:Uint16Array,5126:Float32Array}[a.componentType]
  const stride=Type.BYTES_PER_ELEMENT*{SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type]
  if(!stride||(a.byteStride&&a.byteStride!==stride))throw Error('Expected packed archive data')
  const start=a.byteOffset||0, length=a.count*stride
  const data=view(a.bufferView).subarray(start,start+length)
  if(data.length!==length)throw Error('Incomplete accessor')
  return doc.createAccessor(name,buffer).setType(a.type).setArray(new Type(Uint8Array.from(data).buffer))
 })
 const images=table('images',(image,name)=>{
  const bin=image.extensions?.KHR_binary_glTF
  const type=bin?bin.mimeType:image.uri.slice(5,image.uri.indexOf(';'))
  return doc.createTexture(name).setMimeType(type).setImage(bin?view(bin.bufferView):embedded(image.uri))
 })
 const materials=table('materials',(m,name)=>{
  const states=src.techniques[m.technique].states.enable
  const paint=doc.createMaterial(name).setMetallicFactor(0).setDoubleSided(!states.includes(2884))
   .setAlphaMode(states.includes(3042)?'BLEND':'OPAQUE')
  const diffuse=m.values.diffuse
  if(typeof diffuse==='string'){
   const texture=src.textures[diffuse]
   const sampler=src.samplers[texture.sampler]
   paint.setBaseColorTexture(images.get(texture.source))
   paint.getBaseColorTextureInfo().setMinFilter(sampler.minFilter).setMagFilter(sampler.magFilter)
    .setWrapS(sampler.wrapS).setWrapT(sampler.wrapT)
  }else{
   const [r,g,b,a=1]=diffuse
   paint.setBaseColorFactor([linear(r),linear(g),linear(b),a])
  }
  return paint
 })
 const meshes=table('meshes',(mesh,name)=>{
  const out=doc.createMesh(name)
  for(const p of mesh.primitives){
   const primitive=doc.createPrimitive().setMode(p.mode??4)
    .setIndices(accessors.get(p.indices)).setMaterial(materials.get(p.material))
   for(const [key,id] of Object.entries(p.attributes))primitive.setAttribute(key,accessors.get(id))
   out.addPrimitive(primitive)
  }
  return out
 })
 const matrices=new Map()
 const nodes=table('nodes',(n,name)=>{
  const node=doc.createNode(name)
  if(n.matrix)matrices.set(node,n.matrix)
  else{
   if(n.translation)node.setTranslation(n.translation)
   if(n.rotation)node.setRotation(n.rotation)
   if(n.scale)node.setScale(n.scale)
  }
  return node
 })
 for(const [key,n] of Object.entries(src.nodes)){
  const node=nodes.get(key)
  for(const id of n.children||[])node.addChild(nodes.get(id))
  for(const id of n.meshes||[]){
   if(node.getMesh())node.addChild(doc.createNode().setMesh(meshes.get(id)))
   else node.setMesh(meshes.get(id))
  }
 }
 const scenes=table('scenes',(s,name)=>{
  const scene=doc.createScene(name)
  for(const id of s.nodes)scene.addChild(nodes.get(id))
  return scene
 })
 doc.getRoot().setDefaultScene(scenes.get(src.scene))
 await doc.transform(prune({keepAttributes:true,keepSolidTextures:true}))
 // Several authored matrices contain slight shear. Preserve all 16
 // components instead of decomposing them into rotation and scale.
 class ArchiveIO extends NodeIO {
  async writeJSON(doc,options){
   const data=await super.writeJSON(doc,options)
   doc.getRoot().listNodes().forEach((node,i)=>{
    if(matrices.has(node))data.json.nodes[i].matrix=matrices.get(node)
   })
   return data
  }
 }
 return new ArchiveIO().writeBinary(doc)
}
