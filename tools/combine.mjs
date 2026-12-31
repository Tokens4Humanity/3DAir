import {joinPrimitives} from '@gltf-transform/functions'
// Batch only primitives sharing the exact same transform, material and motion.
// Skins, authored local pivots and morph targets always remain independent.
export function combineFixed(doc){
 const root=doc.getRoot()
 const groups=new Map()
 const mats=root.listMaterials(),parents=[]
 let before=0,after=0
 for(const n of root.listNodes()){
  const mesh=n.getMesh()
  if(!mesh||n.getSkin()||n.listChildren().length)continue
  if(n.getMatrix().some((x,i)=>Math.abs(x-(i%5===0?1:0))>.0000001))continue
  if(mesh.listPrimitives().length!==1)continue
  const p=mesh.listPrimitives()[0]
  if(p.listTargets().length||p.getMode()!==4)continue
  const {m,internal}=n.getExtras()
  const parent=n.getParentNode()
  if(!parents.includes(parent))parents.push(parent)
  const k=[parents.indexOf(parent),mats.indexOf(p.getMaterial()),p.listSemantics().sort().join(','),m?.join(',')||'',+!!internal].join('|')
  if(!groups.has(k))groups.set(k,[])
  groups.get(k).push([n,p])
 }
 for(const values of groups.values()){
  if(values.length<2)continue
  const combined=joinPrimitives(values.map(pair=>pair[1]))
  const first=values[0][0]
  const e=first.getExtras()
  const batch=doc.createMesh('Surface · '+combined.getMaterial().getName()).addPrimitive(combined)
  first.setMesh(batch).setExtras({...e,parts:values.length})
  for(const [n,p] of values){
   before+=p.getIndices().getCount()
   if(n!==first)n.dispose()
  }
  after+=combined.getIndices().getCount()
 }
 if(before!==after)throw Error('Batch lost indices')
}
