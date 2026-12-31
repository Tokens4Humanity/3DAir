import fs from 'node:fs/promises'
import path from 'node:path'
import {createHash} from 'node:crypto'
import sharp from 'sharp'

const registry={
 b772er:[['200ER','AAL AAR AFL AFR AMX ANA ANZ=ANZ-new AUA AZA BAW=BAW-waves BBC CSN DTA MSR=EGY ELY HVN KAC KAL KLM=KLM-New-livery KQA MAS PIA REU SIA=SIA-9V-SVK SVA THA TSO UAE VRG'],['200','CCA CPA COA DAL JAL UAL']],
 b77l:[['200LR','ACA=ACA-New-livery AIC DAL=DAL_N701DN ETH QTR TUA'],['F','AFR=AFR_Cargo BOX CAO ETD FDX GEC=GEC_new LCO SOO TAY UAE=UAES']],
 b77w:[['300ER','AAL ACA=ACA-New-livery AFL AFR=AFR-New-livery ANA ANZ BAW CCA CES CPA CSN DTA ETD EVA GIA KLM=KLM-New-livery MSR PIA QTR REU SIA SVA SWR TAM THY UAE VOZ']],
 at75:[['atr','AAL=EXK ANZ=NZM']],
 b190:[['other','ANZ GLR']],
 dhc6:[['other','LOG=LOG-R KBA=KBA-R FXI=FXI-R']]
}
const historical=new Set(['VRG','COA','SOO','TAY','TSO','AZA','GLR','FXI','AFL'])
const sha=(algo,buf)=>createHash(algo).update(buf).digest('hex')
const svn='https://svn.code.sf.net/p/flightgear/fgaddon/!svn/rvr/22010/trunk/Aircraft/'
export async function extraPaints(record,lib){
 const {key}=record
 if(!registry[key])return
 const paint=lib.paint[key]={}
 const dest='public/paint/'+key+'/'
 await fs.mkdir(dest,{recursive:true})
 for(const [section,sets] of registry[key]){
  let here=path.dirname(record.file)+'/'
  const is777=section!=='atr'&&section!=='other'
  const dir=here+(is777?'Liveries-'+section+'/':'Liveries/')
  for(const entry of sets.split(' ')){
   const [brand,id=brand]=entry.split('=')
   const graphic=(section==='atr'?here:dir)+id+'.png',meta=dir+id+'.xml'
   const img=await fs.readFile(graphic),xm=await fs.readFile(meta)
   const inventory=record.source
   inventory[graphic]=sha('sha256',img);inventory[meta]=sha('sha256',xm)
   const description=xm.toString().match(/<name.*?>(.*?)<\/name>/)?.[1]||brand
   const ref=[record.package,section,id].join('-')
   const source=sha('sha1',img)
   const last=lib.sources[ref]
   const file=dest+brand+'.webp'
   let size=await fs.stat(file).catch(()=>null)
   if(!size||last!==source)await sharp(img).webp({quality:98,effort:5}).toFile(file)
   const {width,height}=await sharp(file).metadata()
   const item=paint[brand]={source:ref,width,height,description,path:graphic.split('/').slice(3).join('/')}
   if(is777)item.variant=section
   if(historical.has(brand)||/till 2009|waves of the city|historic|retro/i.test(description)||key==='b77l'&&brand==='DAL'||key==='b77w'&&brand==='VOZ'||key==='at75'||key==='b190')item.historical=description
   lib.sources[ref]=source
   lib.repositories[ref]=svn+dir.split('/').slice(2).join('/')
  }
 }
}
export async function kitMaterial(key,m){
 const name=m.getName()
 if((['b77w','b77l','b772er'].includes(key)&&name.includes('Exterior white'))||
    key==='dhc6'&&name.includes('Exterior paint2-R')||key==='b190'&&name.includes('Exterior ANZ')||
    key==='at75'&&name.includes('Exterior EXK')){
  m.setExtras({paint:true})
 }else return
 // The two older kits embed a specific airline's finish in the base model.
 // Retain the UVs, mechanical detail and gradient lighting on the neutral skin.
 if(!['at75','b190'].includes(key))return
 const tex=m.getBaseColorTexture()
 const {data,info:{width,height}}=await sharp(tex.getImage()).removeAlpha().raw().toBuffer({resolveWithObject:true})
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const u=x/width,v=y/height,i=(y*width+x)*3
  const r=data[i],g=data[i+1],b=data[i+2]
  let shade
  if(key==='at75'){
   if(v>.55)continue
   const tint=Math.max(r,g,b)-Math.min(r,g,b)
   if(tint<8&&r>178)continue
   if(v>.157&&v<.272||v>.401&&v<.538||tint>12){
    shade=233+9*Math.cos((v>.29?v-.435:v-.18)*24)
   }
  }else if(key==='b190'){
   // Separate rudder panels, two exposed wing tips and the fuselage UV islands.
   // Preserve the rivets, lit panes and emergency decals on both halves.
   const X=u*825,Y=v*825
   const frame=Y<667?Y:1334-Y
   if((Y<=318&&X>(Y<157?343:330)&&X<482&&X<469+Math.min(Y/4,13)&&
       !(Y<48&&X>421)&&!(Y<88&&X>478)&&!(Y>277&&X<2*(Y-277)+334))||
      (Y>=298&&Y<318&&X>314&&X<405))shade=226-0.045*Y
   if(X>365&&X<414&&Y>319&&Y<382&&b-r>4||X<61&&Y>423&&Y<484&&b-r>4)shade=224
   if(frame>530&&frame<635&&X>122&&X<650){
    const row=(t)=>Math.min(244,239-.0039*(t-546)**2)
    if((X<173&&frame>608&&frame<626&&b-r>1)||
       (X>226&&X<390&&frame>543&&frame<617&&b-r>2)||
       (X>440&&X<523&&frame>598&&frame<626&&b-r>1)||
       (X>554&&frame>570&&frame<618&&r<190&&Math.abs(r-g)<12))shade=row(frame)
   }
  }
  if(shade!=null){data[i]=shade;data[i+1]=shade+2;data[i+2]=shade+5}
 }
 tex.setImage(new Uint8Array(await sharp(data,{raw:{width,height,channels:3}}).png().toBuffer()))
}
