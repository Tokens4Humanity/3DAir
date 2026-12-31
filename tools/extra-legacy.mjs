import sharp from 'sharp'
import fs from 'node:fs/promises'
import path from 'node:path'
import {inputRevision} from './community/input-revision.mjs'
const file='public/data/catalog.json'
const lib=JSON.parse(await fs.readFile(file))
const kits=[
 ['b738','737-800','SKY','Liveries-800/SKY-800.png'],
 ['b738','737-800','MAS','Liveries-800/9M-MXA.png','Malaysia Airlines retro',true],
 ['b738','737-800','EXS','Liveries-800/Jet2.png'],
 ['b738','737-800','MSR','Liveries-800/MSR new.png'],
 ['b738','737-800','AEA','Liveries-800/AEA-skyteam.png','Air Europa SkyTeam',true],
 ['a320','A320-family','TAM','Liveries/A320-231/A320-TAM-SA.png','TAM Star Alliance',true],
 ['a380','A380-omega','MAS','Liveries/9M-MNA.png','Malaysia Airlines',true],
 ['b744','747-400','MAS','Liveries/9M-MPD.png','Malaysia Airlines',true]
]
for(const [key,source,op,name,historical,displayOnly] of kits){
 const version=lib.sources[source]
 const repo='.local/fg-'+(source==='A320-family'?'a320':source)
 if(!version||version!==inputRevision(repo))throw Error('Missing pinned repository '+repo)
 const rel=path.join('Models',name),img=sharp(path.join(repo,rel))
 const {width,height}=await img.metadata()
 await img.removeAlpha().webp({quality:98,effort:5}).toFile('public/paint/'+key+'/'+op+'.webp')
 lib.paint[key][op]={source,path:rel,width,height,historical,displayOnly}
}
// Keep obsolete names and hypothetical or virtual liveries in the reference library.
// Modern operators may have inherited the same three-character code.
const retired=new Set('AAN ADR AJM AMC MPH TRK VRD XLF AZA BMA BMI AJA AMO AMS FSR HLF MAH GJA JAI AZL KKK EEZ MCA MON NMB VAU VKG LTU HDA BRT ATL OHK GOL SRJ QAN VRN FCA GUA OOM DAN EXK VRG COA SOO TAY TSO'.split(' '))
for(const [key,paints] of Object.entries(lib.paint)){
 for(const [op,record] of Object.entries(paints)){
  if(retired.has(op)||['b77w/TAM','b77w/VOZ','b77l/DAL','b190/ANZ','b190/GLR','at75/AAL','at75/ANZ','a332/TAM','a20n/NAX'].includes(key+'/'+op))record.displayOnly=true
  if(['b772er/AAL','b772er/DAL','b772er/JAL','b772er/UAL','b77w/TAM','b772er/CPA','b772er/AZA','b77l/LCO','a20n/TAM','a20n/LAN'].includes(key+'/'+op))record.historical=record.description||op
 }
}
await fs.writeFile(file,JSON.stringify(lib))
console.log('Reference kits',kits.length)
