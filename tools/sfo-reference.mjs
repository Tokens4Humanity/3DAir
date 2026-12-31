// Download only the published glTF manifests for UV slot and material verification.
// Restrict downloads to the explicitly licensed, hash-pinned fleet source list.
import fs from 'node:fs'
import {createHash} from 'node:crypto'
import {setTimeout as delay} from 'node:timers/promises'
const served=JSON.parse(fs.readFileSync('.local/livesfo/SERVED.json'))
const dir='.local/m-source'
fs.mkdirSync(dir,{recursive:true})
const jobs=Object.keys(served.reverse)
const sha=b=>createHash('sha256').update(b).digest('hex')
let count=0
async function get(k){
 const [file,digest]=Object.entries(served.assets[k].files).find(([file])=>/^a\/[0-9a-f]{16}\.gltf$/.test(file))
 const dest=dir+'/'+k+'.gltf'
 if(fs.existsSync(dest)&&sha(fs.readFileSync(dest))===digest){count++;return}
 for(let n=0;n<3;n++)try{
  const req=await fetch('https://livesfo.com/m/'+file,{headers:{'user-agent':'3Dair/0.1 (noncommercial GPL model validation)'},signal:AbortSignal.timeout(25000)})
  if(!req.ok)throw Error('HTTP '+req.status)
  const data=Buffer.from(await req.arrayBuffer())
  if(sha(data)!==digest)throw Error('SHA-256 differs from SERVED.json')
  fs.writeFileSync(dest,data);count++;return
 } catch(err){if(n===2)console.log(k,err.message);else await delay(2000*(n+1))}
}
async function worker(){while(jobs.length){await get(jobs.shift());await delay(400)}}
await Promise.all([worker(),worker()])
console.log('Verified',count,'of',Object.keys(served.reverse).length)
if(count!==Object.keys(served.reverse).length)process.exitCode=1
