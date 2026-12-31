import assert from 'node:assert/strict'

// Standalone enclosed meshes identified in the FlightGear sources and
// checked in aircraft coordinates. Gear bay door linings, window seals,
// engine intake walls and shared exterior materials must remain in place.
export function enclosed(af,name){
 if(/^(?:carpet|cockpit|interior)_surface$/.test(name))return true
 if(af==='b77f')return /^(?:cargo_floor|texture_sieges2|lampemur777f|26|coter portef|porte inter|rouleau777f)_surface$/.test(name)
 return af==='b772'&&name==='plafond-placar-sole_surface'
}
// Remove closed furniture before copying the compressed buffers. Compact
// all references in exported order. Each retained block is byte-identical.
export function exteriorOnly(g,bin,changed){
 const af=g.extras.livesfo.airframe
 const root=g.nodes[0]
 const nodes=root.children.map(i=>g.nodes[i]).filter(node=>{
  const parts=g.meshes[node.mesh].primitives
  return !parts.every(p=>enclosed(af,g.materials[p.material].name))
 })
 if(nodes.length===root.children.length&&af!=='b77w')return bin
 assert.deepEqual(g.scenes,[{nodes:[0]}])
 assert.ok(nodes.every(n=>n.mesh!=null&&!n.children))
 g.nodes=[root,...nodes]
 root.children=nodes.map((_,i)=>i+1)
 function compact(key,refs){
  const used=new Set(refs.map(([item,prop])=>item[prop]))
  const map=new Map()
  g[key]=g[key].filter((v,i)=>{
   if(!used.has(i))return false
   map.set(i,map.size)
   return true
  })
  assert.equal(used.size,map.size,key)
  for(const [item,prop] of refs)item[prop]=map.get(item[prop])
  return map
 }
 compact('meshes',nodes.map(n=>[n,'mesh']))
 const prims=g.meshes.flatMap(m=>m.primitives)
 compact('materials',prims.map(p=>[p,'material']))
 const textures=[]
 for(const m of g.materials){
  for(const base of [m,m.pbrMetallicRoughness]){
   for(const [k,v] of Object.entries(base))if(k.endsWith('Texture'))textures.push([v,'index'])
  }
 }
 compact('textures',textures)
 const images=compact('images',g.textures.map(t=>[t,'source']))
 const saved={...changed}
 for(const i of Object.keys(saved))delete changed[i]
 for(const [old,i] of images)if(saved[old])changed[i]=saved[old]
 compact('accessors',prims.flatMap(p=>[[p,'indices'],...Object.keys(p.attributes).map(k=>[p.attributes,k])]))
 compact('bufferViews',g.accessors.map(a=>[a,'bufferView']))
 const blocks=[]
 let offset=0,expanded=0
 for(const v of g.bufferViews){
  const ext=v.extensions.EXT_meshopt_compression
  assert.ok(ext.buffer===0&&v.buffer===1)
  const pos=ext.byteOffset||0
  const block=bin.subarray(pos,pos+ext.byteLength)
  assert.equal(block.length,ext.byteLength)
  const pad=(-offset)&3
  if(pad)blocks.push(Buffer.alloc(pad))
  offset+=pad
  ext.byteOffset=offset
  blocks.push(block)
  offset+=block.length
  expanded=(expanded+3)&~3
  v.byteOffset=expanded
  expanded+=v.byteLength
 }
 g.buffers[0].byteLength=offset
 g.buffers[1].byteLength=expanded
 return Buffer.concat(blocks)
}
