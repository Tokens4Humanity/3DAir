import fs from 'node:fs/promises'
import path from 'node:path'
import {inputRevision as gitId} from './community/input-revision.mjs'
import {NodeIO,getBounds} from '@gltf-transform/core'
import {prune,dedup} from '@gltf-transform/functions'
import sharp from 'sharp'
const io=new NodeIO()
const paintSlots={a318:[0],a319:[0],a320:[0],a321:[0,1,2],a332:[0,1],a333:[0,1],a343:[0,1,2,3],a346:[0],a359:[0],a380:[0],b738:[0],b744:[0],b748:[2],b752:[0],b753:[0,1],b762:[0],b763:[0],b764:[0],b788:[0],b789:[0],cs100:[0],cs300:[0],e170:[1],e190:[1],crj700:[0,1],crj900:[2],q400:[0]}
const neutralize=new Set(['a321','a343','a346','a359','a380','b744','b748','b752','b753','b762','b763','b764','b788','b789','cs100','cs300','q400'])
const catalog={version:1,source:gitId('.local/fr24'),aircraft:{},paint:{},sources:{}}
await fs.mkdir('public/models',{recursive:true})
await fs.copyFile('.local/fr24/LICENSE','public/models/GPL-2.0.txt')
for(const filename of await fs.readdir('.local/converted')){
 const key=filename.split('.')[0]
 const doc=await io.read('.local/converted/'+filename)
 const root=doc.getRoot()
 const images=root.listTextures()
 const slots=paintSlots[key]||[]
 for(const n of root.listNodes())if(/^(?:interior|cockpit_inside|cockpitdoor|cockpitshell|lav\d|seat|pilot$|carpet|passenger|cabin_floor|galley)/i.test(n.getName()))n.setMesh(null)
 for(const m of root.listMaterials()){
  const idx=images.indexOf(m.getBaseColorTexture())
  const paint=slots.includes(idx)
  m.setExtras({slot:idx,paint})
  if(paint&&neutralize.has(key)){
   m.setBaseColorTexture(null).setBaseColorFactor([.91,.925,.94,1])
  }
  m.setMetallicFactor(.08).setRoughnessFactor(.34)
  if(/glass|windshield|window/i.test(m.getName()))m.setBaseColorTexture(null).setBaseColorFactor([.019,.044,.069,1]).setRoughnessFactor(.17).setMetallicFactor(.4)
  m.setAlphaMode('OPAQUE')
 }
 await doc.transform(dedup(),prune({keepAttributes:true}))
 const {min,max}=getBounds(root.listScenes()[0])
 const size=max.map((n,i)=>+(n-min[i]).toFixed(3))
 const tr=root.listMeshes().reduce((s,m)=>s+m.listPrimitives().reduce((a,p)=>a+(p.getIndices()?.getCount()||p.getAttribute('POSITION').getCount())/3,0),0)
 root.getAsset().copyright='FlightGear / FGMEMBERS and Flightradar24 contributors, GPL v2. 3Dair conversion and material edits, 2026-12-26.'
 const file='public/models/'+filename
 await io.write(file,doc)
 catalog.aircraft[key]={size,triangles:Math.round(tr),bytes:(await fs.stat(file)).size}
}
let total=0
async function paints(model,repo,subdir,extras={},auto=true){
 const dest='public/paint/'+model
 await fs.mkdir(dest,{recursive:true})
 const home='.local/fg-'+repo
 const upstream=repo==='a320'?'A320-family':repo
 const hash=catalog.sources[upstream]??=gitId(home)
 const start='Models/'+(subdir.startsWith('-')?'Liveries'+subdir:'Liveries/'+subdir)
 const src=path.join(home,start)
 const entries=auto?Object.fromEntries((await fs.readdir(src)).filter(f=>/^[A-Z]{3}\.png$/.test(f)).map(f=>[f.slice(0,3),f])):{}
 Object.assign(entries,extras)
 const cars=catalog.paint[model]??={}
 for(let [operator,name] of Object.entries(entries)){
  if(name===null||['BOE','MIA','GJA','GOO','VRV','VRA','APT','JAT','AWE','NWA','CDN','MXA','TCX','VRG','SBI','TSO','JKK','NLY','BER','GMI','CSA','WOW','GWI'].includes(operator))continue
  const p=path.join(src,name)
  if(!await fs.stat(p).catch(()=>null)){console.log('missing',model,operator,name);continue}
  const out=dest+'/'+operator+'.webp'
  const im=sharp(p)
  const {width,height}=await im.metadata()
  await im.removeAlpha().webp({quality:96,effort:3}).toFile(out)
  cars[operator]={source:upstream,path:path.relative(home,p),width,height}
  total++
 }
}
const liveries=await fs.readdir('.local/fg-a320/Models/Liveries')
for(const id of ['A318','A319','A320','A321']){
 const files=liveries.filter(s=>s.startsWith(id+'-')&&/^[A-Z0-9]+-[A-Z]{3}\.png$/.test(s))
 await paints(id.toLowerCase(),'a320','',Object.fromEntries(files.map(f=>[f.slice(5,8),f])),false)
}
await paints('a319','a320','A319-111',{AUA:'A319-AUA.png'})
await paints('a320','a320','A320-211',{EZY:'G-EZUI.png',EZS:'G-EZUI.png',EJU:'G-EZUI.png'})
await paints('a320','a320','A320-231',{AUA:'A320-AUA.png'})
await paints('a321','a320','A321-211')
await paints('b738','737-800','-800',{RYR:'RYR-800.png',QFA:'QFA-800.png',THY:'THY-800.png',TRA:'TRA-800.png',TUI:'TUI-800.png',ARG:'ARG-800.png',JEX:null})
await paints('a359','A350XWB','')
for(let suffix of ['203','223','243'])await paints('a332','A330-200','A330-'+suffix)
for(let suffix of ['303','323','343'])await paints('a333','A330-300','A330-'+suffix)
await paints('a343','A340-313X','')
await paints('a346','A340-600HGW','')
await paints('a380','A380-omega','',{UAE:'A6-EOA.png',DLH:'D-AIMB.png',QFA:'VH-OQB.png',BAW:'G-XLEA.png',SIA:'9V-WEB.png',ETD:'ETD.png'},false)
await paints('b744','747-400','')
await paints('b748','747-8i','748I',{DLH:'Lufthansa_fuselage_new.png',KAL:'Korean_fuselage.png',CCA:'CCA.png'},false)
await paints('b788','787-8','')
await paints('b789','787-9','',{ACA:'ACA-new-livery.png',DAL:null})
for(let suffix of ['200ER','300ER','400ER'])await paints('b76'+suffix[0],'767','767-'+suffix)
await paints('cs100','CSeries','CS100',{SWR:'swiss.png'},false)
await paints('cs300','CSeries','CS300',{BTI:'BTI.png'},false)
await paints('e170','E-jet-family','ERJ170',{AFR:'AirFrance.png',DAL:'Delta.png',BAW:'BritishAirways.png',LOT:'LOT.png'},false)
await paints('e190','E-jet-family','ERJ190',{JBU:'N274JB.png',DLH:'Lufthansa.png',FIN:'Finnair.png',AZU:'Azul.png'})
await paints('crj900','CRJ700-family','CRJ900')
await paints('crj700','CRJ700-family','CRJ700')
await paints('q400','Q400','',{QXE:'alaska.png',WIF:'wideroe.png',LGL:'luxair.png',POE:'porter.png',QLK:'qlk.png',AUA:'austrian.png',ACA:'aca.png'})
await fs.writeFile('public/data/catalog.json',JSON.stringify(catalog,null,2))
console.log('Prepared',Object.keys(catalog.aircraft).length,'types and',Object.values(catalog.paint).reduce((a,b)=>a+Object.keys(b).length,0),'paint options')
