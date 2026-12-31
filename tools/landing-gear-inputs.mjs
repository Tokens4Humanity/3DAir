// Decode only the exterior meshes the aircraft library ships. Node and
// primitive indices survive duplicate object names and multi-material GLBs.
import {NodeIO} from '@gltf-transform/core'
import {Matrix4,Vector3,Box3} from 'three'
import {createHash} from 'node:crypto'
import fs from 'node:fs/promises'
import archive from '../src/archive-fittings.json' with {type:'json'}
const dir='.local/landing-gear'
await fs.mkdir(dir,{recursive:true})
const io=new NodeIO()
const keys=process.argv.slice(2)
if(!keys.length)keys.push('e170','e175','e190','e195',...Object.keys(JSON.parse(await fs.readFile('tools/landing-gear-spec.json','utf8'))))
const point=p=>p.toArray().map(x=>Number(x.toFixed(7)))
for(const key of keys){
 if(!/^[a-z0-9]+$/.test(key))throw Error('Invalid model key')
 const bytes=await fs.readFile('public/models/'+key+'.glb')
 const hash=createHash('sha256').update(bytes).digest('hex')
 const g=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)))
 if(g.extras?.mechanism||g.extras?.air3d)throw Error('Existing mechanism on '+key)
 const nodes=(await io.readBinary(bytes)).getRoot().listNodes(), bounds=new Box3(),meshes=[]
 for(const [i,n] of nodes.entries()){
  const obj=n.getMesh()
  if(!obj)continue
  for(const [primitive,p] of obj.listPrimitives().entries()){
   const pos=p.getAttribute('POSITION')
   if(!pos||p.getMode()!==4)continue
   const frame=new Matrix4().fromArray(n.getWorldMatrix())
   const positions=[],indices=p.getIndices(),faces=[]
   for(let j=0;j<pos.getCount();j++){
    const v=new Vector3(...pos.getElement(j,[])).applyMatrix4(frame)
    bounds.expandByPoint(v)
    positions.push(point(v))
   }
   for(let j=0;j<(indices||pos).getCount();j+=3)
    faces.push(indices?[indices.getScalar(j),indices.getScalar(j+1),indices.getScalar(j+2)]:[j,j+1,j+2])
   meshes.push({index:meshes.length,name:n.getName(),node:i,primitive,mesh:g.nodes[i].mesh,
    joints:!!archive[key]?.parts[i],positions,faces})
  }
 }
 const doc={id:key,hash,min:point(bounds.min),max:point(bounds.max),nodes:nodes.length,meshes}
 await fs.writeFile(dir+'/'+key+'.json',JSON.stringify(doc))
 console.log(key,meshes.length,'primitives')
}
