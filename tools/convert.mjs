import fs from 'node:fs/promises'
import path from 'node:path'
import {convertArchive} from './archive-gltf.mjs'
import {NodeIO, getBounds} from '@gltf-transform/core'
const dir='.local/fr24/models'
await fs.mkdir('.local/converted',{recursive:true})
const io=new NodeIO()
for(let file of await fs.readdir(dir)){
 if(!/\.(glb|gltf)$/.test(file)||file.includes('falcon'))continue
 const result=await convertArchive(await fs.readFile(path.join(dir,file)))
 const doc=await io.readBinary(result)
 const root=doc.getRoot()
 const {min,max}=getBounds(root.listScenes()[0])
 console.log(file, min.map((v,i)=>(max[i]-v).toFixed(2)).join(' x '),root.listTextures().length,root.listMeshes().length)
 await fs.writeFile('.local/converted/'+file.split('.')[0]+'.glb',result)
}
