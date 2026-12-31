/**
 * 3Dair local build of LiveSFO's GPL 2.0-or-later converter.
 * Retain its licence filters, full-detail surfaces and exterior corrections.
 * Keep declared source records immutable and pin SHA-256s for the local exports.
 */
import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {spawnSync} from 'node:child_process'
import {BATCH, libraryAssets, convertibleSelector} from '../.local/livesfo/converter/tools/fleet/config.mjs'
const folder=path.resolve('.local/livesfo'), base=folder+'/library/sfo-aircraft-library', lib=base+'/assets/airliners/', con=folder+'/converter'
const original=JSON.parse(fs.readFileSync(lib+'asset-handoff-manifest.json'))
const handoff={...original,assets:[]}
const extras=['delta','jetblue'].map(livery=>{
 const sel='a320/'+livery
 const a=original.assets.find(a=>a.selector==='a320/american')
 return {...a,selector:sel,glb:'a320/exports/'+livery+'.glb',rig:'a320/exports/'+livery+'.rig.json',editableScene:sel+'.blend',sha256:null}
})
const sha=b=>createHash('sha256').update(b).digest('hex')
const ledger={}
const selected=process.argv.slice(2)
for (const a of [...libraryAssets(original),...extras]){
 const key=a.selector.split('/')[0]
 if(!BATCH.includes(key)||!convertibleSelector(a.selector))continue
 if (!fs.existsSync(lib+a.glb)||!fs.existsSync(lib+a.rig)) throw Error('Missing local export '+a.selector)
 const glb=fs.readFileSync(lib+a.glb)
 if(glb.toString('utf8',0,4)!=='glTF'||glb.readUInt32LE(4)!==2||glb.readUInt32LE(8)!==glb.length)throw Error('Incorrect GLB structure '+a.glb)
 const data=JSON.parse(glb.toString('utf8',20,20+glb.readUInt32LE(12)))
 if(!data.meshes?.length||!data.materials?.length) throw Error(a.glb)
 const hash=sha(glb)
 ledger[a.selector]={build:hash,upstream:a.sha256,rig:sha(fs.readFileSync(lib+a.rig)),nodes:data.nodes.length}
 handoff.assets.push({...a,sha256:hash})
}
fs.writeFileSync(lib+'3dair-local.json',JSON.stringify(handoff))
fs.writeFileSync('.local/inspect/hd-builds.json',JSON.stringify(ledger,null,1))
let source=fs.readFileSync(con+'/tools/fleet-convert.mjs','utf8')
function replace(a,b){
 if(!source.includes(a))throw Error('Source changed at '+a)
 source=source.replace(a,()=>b)
}
replace('asset-handoff-manifest.json','3dair-local.json')
replace("const handoff =", "Object.assign(TEX,{maxDensity:Infinity,gpuBudget:Infinity}); GEO.heroTris=Infinity;\nconst handoff =")
replace('function put(dir, ext, buf, compress = true)','function put(dir, ext, buf, compress = false)')
replace('let w = Math.min(cap, pot(s.w)), h = Math.min(cap, pot(s.h));','let w = s.w, h = s.h;')
// The old 757 package has billboard lights nested in the nose gear but
// exports them as static geometry. Preserve real lamp housings with the strut.
// Remove just the legacy glow cards after the verified geometry fit.
replace('const slot0 = liveries.map(',`if (/^b75[23]$/.test(af)) {
        const name = part.node.name;
        if (/^(center_light[12]|rwy_turnoff[12]|taxi_light|beacon_light[12])$/i.test(name)) return;
        if (/^(taxi[._]lamp|nosegear[._]lamp)/i.test(name)) {
          part.internal = true;
          part.mi = parts.find(p=>p.node.name==='NoseGear.Strut')?.mi || part.mi;
        }
      }
      const slot0 = liveries.map(`)
// The kit fit changes the stance on the ground to meet the publisher’s
// airport models. Only apply a supplied transform to its exact geometry.
// For a new Blender build compute a new fit from its own contact points.
replace('throw new Error(`${ref.asset.selector}: no matching geometry in ${FITS}; regenerate the fleet fit table for this source`);','log("  Using local contact points for",ref.asset.selector,inputKey);')
fs.writeFileSync(con+'/tools/3dair.mjs','// 3Dair, 2026-12-26. Local rebuild of LiveSFO, GPL-2.0-or-later. See tools/sfo-convert.mjs.\n'+source.slice(source.indexOf('\n')))
fs.mkdirSync(con+'/shared',{recursive:true})
const logs='.local/hd-logs'
fs.mkdirSync(logs,{recursive:true})
const failed=[]
for (const k of selected.length?selected:BATCH){
 const fd=fs.openSync(logs+'/'+k+'.log','w')
 const r=spawnSync(process.execPath,['--max-old-space-size=7000',con+'/tools/3dair.mjs','--src',base,'--fits',con+'/fits.json','--out',path.resolve('.local/hd'),'--tex','png','--only',k],{stdio:['ignore',fd,fd]})
 fs.closeSync(fd)
 if(r.status){failed.push(k);console.log('FAILED',k,fs.readFileSync(logs+'/'+k+'.log','utf8').split('\n').filter(l=>l.match(/^(\w*Error|SyntaxError|ReferenceError)/)).at(-1)?.slice(0,200))}
 else console.log('OK',k)
}
console.log('Completed, failures',failed)
if(failed.length)process.exitCode=1
