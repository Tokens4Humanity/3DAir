import {extraPaints,kitMaterial} from './extra-paints.mjs'
import {combineFixed} from './combine.mjs'
import fs from 'node:fs/promises'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {NodeIO,getBounds} from '@gltf-transform/core'
import {dedup,prune} from '@gltf-transform/functions'
import sharp from 'sharp'
const io=new NodeIO()
const file='public/data/catalog.json'
const lib=JSON.parse(await fs.readFile(file))
const plan=JSON.parse(await fs.readFile('.local/inspect/ga-plan.json'))
const svn='https://svn.code.sf.net/p/flightgear/fgaddon/!svn/rvr/22010/trunk/Aircraft/'
const source='https://airtraffic.stream/fleet/light-planes-source.zip'
const lightHash='be20c958345219f823ad96009954120f6d93a0cb8ef75ee7ac16e4b9733a99fe'
const selection=new Set(process.argv.slice(3))
const inspect=process.argv[2]==='--inspect',merge=process.argv[2]==='--merge'
if(process.argv[2]&&(!inspect&&!merge||!selection.size))throw Error('Use --inspect or --merge followed by a list of model keys')
const entries=merge?JSON.parse(await fs.readFile('public/data/ga-credits.json')):{}
const types=merge?{...(await import('../src/general.js')).general}:{}
if(inspect)await fs.mkdir('.local/qa/models',{recursive:true})
const sha=buf=>createHash('sha256').update(buf).digest('hex')
const round=x=>+x.toFixed(5)
async function erjPaint(main,record){
 // The original has bmi painted over the upper fuselage and tail.
 // Neutralise just these paint islands, keeping wing and tyre UVs unchanged.
 const {data,info:{width,height}}=await sharp(main.getImage()).removeAlpha().raw().toBuffer({resolveWithObject:true})
 const pixels=data.slice()
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const i=(y*width+x)*3,u=x/width,v=y/height
  if(v>.347&&!(v>.918&&u<.55))continue
  const shade=219+6*Math.cos(23*v)-4*Math.sin(u*3.1)
  pixels[i]=shade;pixels[i+1]=shade+3;pixels[i+2]=shade+6
 }
 main.setImage(new Uint8Array(await sharp(pixels,{raw:{width,height,channels:3}}).png().toBuffer()))
 const dir=path.dirname(record.file)+'/Liveries/'
 const file=dir+'2048x2048/DAL.png'
 for(const inFile of [file,dir+'DAL.xml',dir+'Readme.txt'])record.source[inFile]=sha(await fs.readFile(inFile))
 await fs.mkdir('public/paint/e145',{recursive:true})
 const stats=await sharp(file).webp({quality:98,effort:5}).toFile('public/paint/e145/DAL.webp')
 lib.paint.e145={DAL:{source:'ERJ145-DAL',width:stats.width,height:stats.height,historical:'Delta Connection'}}
 lib.sources['ERJ145-DAL']=createHash('sha1').update(await fs.readFile(file)).digest('hex')
 lib.repositories['ERJ145-DAL']=svn+'Embraer-ERJ-145/Models/Liveries/'
}
const dashPaint={
 dh8b:{100:['tok'],200:['grl','fxi','wif-new']},
 dh8c:{300:['aca','aie','anz','wif']},
 dh8d:{400:['aca','aua','bbc','bee-GJECP','bel','ber','bti','elo','fxi','lgl','lot','poe','qlk','qxe2','sas','sat','wif']}
}
const legacy=new Set(['FXI','AUA','BEE','BEL','BER','BTI','ELO','LOT','QXE','SAS'])
async function dashCoats(row){
 const k=row.key,paint=lib.paint[k]={}
 const dest='public/paint/'+k+'/'
 await fs.mkdir(dest,{recursive:true})
 for(const [series,files] of Object.entries(dashPaint[k])){
  for(const name of files){
   const code=name.substring(0,3).toUpperCase()
   const dir='DHC-8/Models/Liveries/dhc-8-'+series+'-jsb/'
   const src='.local/fgaddon/'+dir+name
   const png=await fs.readFile(src+'.png'),meta=await fs.readFile(src+'.xml')
   for(const [ext,data] of [['.xml',meta],['.png',png]])row.source[src+ext]=sha(data)
   const source='DHC-8-'+series+'-'+name
   const result=await sharp(png).webp({quality:98,effort:5}).toBuffer({resolveWithObject:true})
   const {width,height}=result.info
   await fs.writeFile(dest+code+'.webp',result.data)
   paint[code]={source,width,height,series,description:meta.toString().match(/<name.*?>(.*?)<\/name>/)?.[1]}
   if(legacy.has(code))paint[code].historical=code
   lib.sources[source]=createHash('sha1').update(png).digest('hex')
   lib.repositories[source]=svn+dir
  }
 }
}
for(const record of plan){
 const {key,code,label,paths,internal,motions,credits}=record
 if(selection.size&&!selection.has(key))continue
 const doc=await io.read('.local/inspect/'+key+'-detail.glb')
 const root=doc.getRoot()
 const pkg=record.package??record.file.split('/')[2]
 const fg=record.file.includes('/fgaddon/')
 if(dashPaint[key])await dashCoats(record)
 await extraPaints(record,lib)
 for(const m of root.listMaterials()){
  m.setDoubleSided(true)
  await kitMaterial(key,m)
  if(dashPaint[key]&&m.getName().includes('Exterior dhc-8-'))m.setExtras({paint:true})
  if(key==='e145'&&m.getBaseColorTexture()){
   await erjPaint(m.getBaseColorTexture(),record)
   m.setExtras({paint:true})
  }
  if(m.getName().endsWith('Windscreen'))m.setExtras({glaze:true})
 }
 const license=record.licence||'GPL-2.0'
 if(license==='GPL-3.0')await fs.copyFile(path.dirname(record.file)+'/../LICENSE','public/models/GPL-3.0.txt')
 root.getAsset().copyright=credits.join(', ')+' and FlightGear contributors. '+license+'. 3Dair exterior assembly, material and motion conversion 2026-12-26.'
 const {min,max}=getBounds(root.listScenes()[0])
 const size=max.map((n,i)=>round(n-min[i]))
 const [span,H,L]=size
 const dims={span,H,L}
 const lights=[]
 const matches=(re)=>root.listNodes().filter(n=>re.test(n.getExtras().part||''))
 // Reuse positions authored in these aircraft. No guessed wingtip coordinates.
 for(const n of matches(/^(NavLight\.|(?:Left|Right)NavLight$|lampe(?:trs)?(?:green|red|D$|G$)|feu(?:green|red|D$|G$))/i)){
  if(!n.getMesh())continue
  const b=getBounds(n)
  const p=b.max.map((x,i)=>round((x+b.min[i])*.5))
  if(Math.abs(p[0])<span*.425||lights.some(l=>Math.sign(l.p[0])===Math.sign(p[0])))continue
  lights.push({k:'nav',p,col:p[0]>0?[.06,1,.21]:[1,.025,.01]})
 }
 combineFixed(doc)
 await doc.transform(dedup(),prune({keepAttributes:true}))
 const data={motions,airframe:key,dims,lights,stock:true}
 root.setExtras({air3d:data})
 let triangles=0
 for(const n of root.listNodes()){
  const info=n.getExtras()
  for(const p of n.getMesh()?.listPrimitives()||[])triangles+=(p.getIndices()?.getCount()||p.getAttribute('POSITION').getCount())/3
  if(info.part&&paths[info.part]&&String(info.m)!==String(paths[info.part]))throw Error('Missing motion for '+info.part)
 }
 const bytes=await io.writeBinary(doc)
 await fs.writeFile((inspect?'.local/qa/models/':'public/models/')+key+'.glb',bytes)
 lib.aircraft[key]={size,triangles,bytes:bytes.byteLength,source:pkg,rotors:0,animated:true}
 types[code]=[key,label]
 entries[code]={label,package:pkg,credit:credits,source:record.website||(fg?svn+pkg+'/':source),archiveSha256:fg||record.website?undefined:lightHash,license,terms:record.terms,policy:record.policy,changes:'Isolated exterior, converted materials and animations to glTF. '+(key==='e145'?'Neutral finish and optional Delta Connection texture by Jonathan Redpath.':''),sources:Object.fromEntries(Object.entries(record.source).map(([k,v])=>[k.split('/').slice(2).join('/'),v]))}
 console.log(key,triangles,'triangles',size,lights.length,'lights')
}
if(!inspect){
await fs.writeFile('public/data/ga-credits.json',JSON.stringify(entries,null,2))
await fs.writeFile('src/general.js','// Generated by tools/ga-pack.mjs. See public/data/ga-credits.json.\nexport const general='+JSON.stringify(types,null,1)+'\n')
await fs.writeFile(file,JSON.stringify(lib))
}
