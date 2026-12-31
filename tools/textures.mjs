import {NodeIO} from '@gltf-transform/core'
import fs from 'node:fs/promises'
import sharp from 'sharp'
const io=new NodeIO()
for(let f of await fs.readdir('.local/converted')){
 const doc=await io.read('.local/converted/'+f)
 const root=doc.getRoot()
 const images=root.listTextures()
 const name=f.split('.')[0]
 await fs.mkdir('.local/inspect/'+name,{recursive:true})
 for(let [i,tex] of images.entries()){
 const im=sharp(tex.getImage())
 const {width,height}=await im.metadata()
 await im.resize({width:512,height:512,fit:'inside'}).png().toFile('.local/inspect/'+name+'/'+i+'.png')
 console.log(name,i,tex.getName(),width,height,root.listMaterials().filter(m=>m.getBaseColorTexture()===tex).map(m=>m.getName()).join(',').slice(0,120))
 }
}
