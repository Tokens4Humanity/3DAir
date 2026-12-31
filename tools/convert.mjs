import fs from 'node:fs/promises'
import path from 'node:path'
import pipeline from 'gltf-pipeline'
import {NodeIO, getBounds} from '@gltf-transform/core'
const dir='.local/fr24/models'
await fs.mkdir('.local/converted',{recursive:true})
const io=new NodeIO()
for(let file of await fs.readdir(dir)){
 if(!/\.(glb|gltf)$/.test(file)||file.includes('falcon'))continue
 try{
 const b=await fs.readFile(path.join(dir,file))
 const options={resourceDirectory:path.resolve(dir),baseColorTextureNames:['u_diffuse','diffuse'],baseColorFactorNames:['u_diffuse','diffuse']}
 const result=file.endsWith('.glb')?await pipeline.processGlb(b,options):await pipeline.gltfToGlb(JSON.parse(b),options)
 const doc=await io.readBinary(result.glb)
 const root=doc.getRoot()
 const {min,max}=getBounds(root.listScenes()[0])
 console.log(file, min.map((v,i)=>(max[i]-v).toFixed(2)).join(' x '),root.listTextures().length,root.listMeshes().length)
 await fs.writeFile('.local/converted/'+file.split('.')[0]+'.glb',result.glb)
 }catch(e){console.error(file,e.message)}
}
