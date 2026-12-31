import fs from 'node:fs/promises'
import path from 'node:path'
import {inputRevision as rev} from './community/input-revision.mjs'
import {NodeIO,getBounds} from '@gltf-transform/core'
import {dedup,prune,join} from '@gltf-transform/functions'
import sharp from 'sharp'
const io=new NodeIO()
const file='public/data/catalog.json'
const lib=JSON.parse(await fs.readFile(file))
const kits={
 'A320neo':{repo:'FGMEMBERS/A320neo',models:['a19n','a20n','a21n']},
 '737-MAX':{repo:'REXO-77/737-MAX',models:['b37m','b38m','b39m','b3xm']},
 'c172p':{repo:'c172p-team/c172p',models:['c172']},
 'E-jet-family':{repo:'FGMEMBERS/E-jet-family',models:['e175','e195']},
 '757-200':{repo:'FGMEMBERS/757-200',models:[]}
}
const read=async dir=>JSON.parse(await fs.readFile(dir))
lib.repositories??={}
lib.version=2
for(const [family,{repo,models}] of Object.entries(kits)){
 const folder='.local/fg-'+family
 const sha=rev(folder)
 lib.sources[family]=sha
 lib.repositories[family]=repo
 for(const key of models){
  const doc=await io.read('.local/inspect/'+key+'-detail.glb')
  const root=doc.getRoot()
  const cfg=await read('.local/inspect/'+key+'-build.json')
  for(const m of root.listMaterials()){
   m.setDoubleSided(true)
   const base=m.getBaseColorTexture()
   if(m.getExtras().paint&&['b37m','b38m'].includes(key)){
    base.setImage(await fs.readFile(folder+'/Models/737-9.png'))
   }
   if(m.getExtras().paint&&key==='a21n'){
    m.setBaseColorTexture(null).setBaseColorFactor([.91,.925,.94,1])
   }
  }
  root.getAsset().copyright=repo+' contributors, GPL v2. 3Dair exterior assembly, materials, dimensions and conversion 2026-12-26.'
  await doc.transform(dedup(),join({filter:n=>!n.getName().startsWith('Rotor'),cleanup:false}),prune({keepAttributes:true}))
  const {min,max}=getBounds(root.listScenes()[0])
  const size=max.map((n,i)=>+(n-min[i]).toFixed(4))
  const rotors=root.listNodes().filter(n=>n.getMesh()&&n.getName().startsWith('Rotor')).length
  const triangles=Math.round(root.listMeshes().reduce((s,m)=>s+m.listPrimitives().reduce((a,p)=>a+(p.getIndices()?.getCount()||p.getAttribute('POSITION').getCount())/3,0),0))
  const dest='public/models/'+key+'.glb'
  await io.write(dest,doc)
  const info={size,triangles,bytes:(await fs.stat(dest)).size,source:family,rotors,originalDimensions:cfg.original}
  if(key.startsWith('b3'))info.detail='Exterior adjusted to published overall dimensions using two cylindrical fuselage sections.'
  lib.aircraft[key]=info
  console.log(key,size,triangles,rotors,root.listMeshes().length)
 }
}
async function set(key,family,base,entries){
 const dest='public/paint/'+key
 await fs.mkdir(dest,{recursive:true})
 const records=lib.paint[key]={}
 for(const [code,tuple] of Object.entries(entries)){
  const [file,engine]=Array.isArray(tuple)?tuple:[tuple]
  const relative='Models/'+base+file+'.png'
  const im=sharp('.local/fg-'+family+'/'+relative)
  const {width,height}=await im.metadata()
  if(process.argv.includes('--refresh')||!await fs.stat(dest+'/'+code+'.webp').catch(()=>null))await im.removeAlpha().webp({quality:97,effort:3}).toFile(dest+'/'+code+'.webp')
  const record=records[code]={source:family,path:relative,width,height}
  if(engine){
   const relative='Models/Liveries-engine/'+engine+'.png'
   if(process.argv.includes('--refresh')||!await fs.stat(dest+'/'+code+'-engine.webp').catch(()=>null))await sharp('.local/fg-'+family+'/'+relative).removeAlpha().webp({quality:97,effort:3}).toFile(dest+'/'+code+'-engine.webp')
   record.engine=relative
  }
  if(key==='b752'&&code==='DAL')record.historical='Widget'
  if(key==='b38m')record.retarget='737 MAX 9 paint kit'
 }
}
const neo=(key,major,ops)=>set(key,'A320neo','Liveries/A'+major+'neo-',Object.fromEntries(ops.split(' ').map(s=>[s,s])))
delete lib.paint.a19n
await neo('a20n',320,'ACA CSN DLH EIN EZY JBU LAN NAX QTR SAS TAM THY VLG')
await neo('a21n',321,'CEB DLH')
const max9={ASA:['ASA','ASA'],CMP:['CMP-MAX9'],ICE:['ICE','ICE'],LNI:['LNI','LNI'],THY:'THY',TLM:'TLM',UAL:['UAL-2019','UAL-2019']}
await set('b39m','737-MAX','Liveries-9/',max9)
await set('b38m','737-MAX','Liveries-9/',{CMP:max9.CMP,ICE:max9.ICE,LNI:max9.LNI,THY:'THY',UAL:max9.UAL})
await set('b3xm','737-MAX','Liveries-10/',{UAL:['UAL-2019','UAL-2019']})
await set('e175','E-jet-family','Liveries/ERJ175/',{DAL:'Delta',ACA:'AirCanada',UAL:'UnitedExpress',RJA:'RoyalJordanian',LOT:'SP-LIH'})
await set('e195','E-jet-family','Liveries/ERJ195/',{AZU:'Azul',LOT:'LOT',DLH:'Lufthansa',AEA:'AirEuropa',RJA:'RoyalJordanian',DLA:'DLA'})
await set('b752','757-200','',{DAL:'DAL-widget',AAL:'AAL-new',UAL:'Liveries/UAL',BAW:'BAW',CCA:'CCA',CFG:'CFG',ICE:'Liveries/ICE',FIN:'FIN',KLM:'KLM',SVA:'SVA'})
await set('b753','757-200','',{UAL:'UAL-300',CFG:'CFG-300-New'})
await fs.writeFile(file,JSON.stringify(lib,null,2))
console.log('Catalog',Object.keys(lib.aircraft).length,Object.values(lib.paint).reduce((a,m)=>a+Object.keys(m).length,0))
