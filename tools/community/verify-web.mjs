// Check the public browser tree without any Hugging Face login or Python install.
import {createHash} from 'node:crypto'
import {lstatSync,readFileSync,realpathSync,readdirSync,writeFileSync} from 'node:fs'
import {join,dirname,resolve,posix} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {publicFile,webFile} from './public-files.mjs'

const root=realpathSync(fileURLToPath(new URL('../..',import.meta.url)))
const lock='assets/web.lock.json'
const extras=['src/archive-fittings.json','src/fan-geometry.json','src/landing-gear-index.json','src/editable-types.json','tools/landing-gear-spec.json']
function check(valid,why){if(!valid)throw Error(why)}
function contents(path){
 const src=join(root,path)
 check(publicFile(path)&&realpathSync(src)===src&&lstatSync(src).isFile(),'Unapproved path '+path)
 return readFileSync(src)
}
function files(dir){
 const found=[]
 for(const item of readdirSync(join(root,dir),{withFileTypes:true})){
  if(item.name==='.DS_Store')continue
  const path=dir+'/'+item.name
  if(item.isDirectory())found.push(...files(path))
  else{
   check(item.isFile()&&publicFile(path),'Unapproved web file '+path)
   found.push(path)
  }
 }
 return found
}
export function webInventory(update=false){
 const destinations=[...files('public'),...extras].sort()
 const paths=new Set(destinations)
 const counts={base:0,detailed:0,gear:0}
 const records={}
 let bytes=0
 for(const name of destinations){
  const b=contents(name)
  check(b.length>0&&b.length<50*1024**2,'Unexpected size '+name)
  check(!b.subarray(0,7).equals(Buffer.from('BLENDER')),'Blender input in web export')
  if(name.endsWith('.glb')){
   check(b.toString('ascii',0,4)==='glTF'&&b.readUInt32LE(4)===2&&b.readUInt32LE(8)===b.length,'Bad GLB '+name)
   counts[name.startsWith('public/mechanisms/')?'gear':'base']++
  }
  if(name.endsWith('.gltf')){
   const model=JSON.parse(b)
   check(model.asset.version==='2.0'&&model.meshes?.length>0,'Bad model '+name)
   for(const part of [...model.buffers,...model.images||[]]){
    if(!part.uri){check(Number.isInteger(part.bufferView)||part.extensions?.EXT_meshopt_compression?.fallback===true,'Missing buffer '+name);continue}
    const path=posix.normalize(posix.join(dirname(name).replaceAll('\\','/'),part.uri))
    check(paths.has(path)&&webFile(path)&&path.startsWith('public/fleet/'),'Unexpected dependency '+name)
   }
   counts.detailed++
  }
  records[name]=[b.length,createHash('sha256').update(b).digest('hex')]
  bytes+=b.length
 }
 const result={version:1,counts,bytes,files:records}
 if(update){
  writeFileSync(join(root,lock),JSON.stringify(result,null,0).replaceAll('],"','],\n"')+'\n')
 }else{
  const known=JSON.parse(contents(lock))
  for(const path of new Set([...Object.keys(known.files),...destinations])){
   check(JSON.stringify(known.files[path])===JSON.stringify(records[path]),'Missing or changed web file '+path)
  }
  check(known.version===1&&known.bytes===bytes&&JSON.stringify(known.counts)===JSON.stringify(counts),'Web inventory changed')
 }
 console.log(destinations.length+' web files, '+bytes+' bytes. '+counts.base+' base models, '+counts.detailed+' detailed models, '+counts.gear+' gear kits.')
 return result
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 try{webInventory(process.argv.includes('--record'))}
 catch(error){console.error(error.message);process.exitCode=1}
}
