import {createHash} from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
export const hash=b=>createHash('sha256').update(b).digest('hex').slice(0,16)
export async function activeFleet(){
 const index=JSON.parse(await fs.readFile('public/data/detail.json'))
 const assets=new Map()
 for(const [key,record] of Object.entries(index.aircraft)){
  const g=JSON.parse(await fs.readFile('public/fleet/'+record.path))
  const files=[record.path,...g.buffers.concat(g.images).filter(a=>a.uri).map(a=>path.posix.join(path.posix.dirname(record.path),a.uri))]
  for(const file of files)if(!/^[agt]\/[a-f0-9]{16}\.(gltf|bin|png|jpg|webp)$/.test(file))throw Error('Unexpected artifact '+file)
  assets.set(key,{record,g,files})
 }
 return assets
}
// On reruns retain superseded generated files locally, outside the web root.
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const keep=new Set([...await activeFleet()].flatMap(([,a])=>a.files))
 let size=0,count=0
 for(const dir of ['a','t','g']){
  const archive='.local/retired-fleet/'+dir
  await fs.mkdir(archive,{recursive:true})
  for(const file of await fs.readdir('public/fleet/'+dir)){
   if(keep.has(dir+'/'+file)||!/^[a-f0-9]{16}\.(gltf|bin|png|jpg|webp)$/.test(file))continue
   const src='public/fleet/'+dir+'/'+file
   const bytes=await fs.readFile(src)
   if(hash(bytes)!==file.split('.')[0])continue
   if(process.argv.includes('--archive'))await fs.rename(src,archive+'/'+file)
   count++;size+=bytes.length
  }
 }
 console.log(keep.size,'active artifacts,',count,'unused',size,'bytes')
}
