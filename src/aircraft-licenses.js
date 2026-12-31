// Join by the actual mesh key or glTF path, never by the aircraft name.
// A single ICAO type can have several unrelated exteriors and paint sources.
import {hangarIndex,cleanName} from './hangar-index.js'
import editable from './editable-types.json' with {type:'json'}
import gears from './landing-gear-index.json' with {type:'json'}

export const files=['data/catalog','data/detail','data/kit-names','fleet/credits','data/ga-credits','data/reference-credits']
export const repo='https://github.com/Tokens4Humanity/3DAir'
export const guide=repo+'/blob/main/docs/AIRCRAFT-RIGHTS.md'
export const terms={
 'GPLv2':'/models/GPL-2.0.txt','GPLv2+':'/models/GPL-2.0.txt','GPLv3':'/models/GPL-3.0.txt',
 'CC BY 2.0':'https://creativecommons.org/licenses/by/2.0/',
 'CC BY 4.0':'https://creativecommons.org/licenses/by/4.0/',
 'CC0':'https://creativecommons.org/publicdomain/zero/1.0/',
 'Public domain':'https://creativecommons.org/publicdomain/mark/1.0/',
 '3DAir branding':repo+'/blob/main/LICENSE.md#reserved-uses'
}
const names={'gpl-2.0':'GPLv2','gpl-2.0-or-later':'GPLv2+','gpl-3.0':'GPLv3','cc-by-2.0':'CC BY 2.0'}
function label(value){
 const license=names[value?.toLowerCase()]
 if(!license)throw Error('Missing license record for '+value)
 return license
}
function upstream(catalog,id){
 const source=catalog.repositories[id]||'FGMEMBERS/'+id
 // A fully qualified release link or a path within an existing tree
 // is already pinned. Its catalog digest can identify an image, not a commit.
 if(source.startsWith('https://svn.code.sf.net/')||source.includes('/releases/tag/')||source.includes('/tree/'))return source
 const url=source.startsWith('https://')?source:'https://github.com/'+source
 const commit=catalog.sources[id]
 if(!/^[a-f0-9]{40}$/.test(commit))throw Error('Missing revision for '+id)
 return url+'/tree/'+commit
}
const baseKeys=new Set('a318 a319 a320 a321 a332 a333 a343 a346 a359 a380 an225 ask21 atr42 b736 b737 b738 b739 b744 b748 b752 b753 b762 b763 b764 b772 b773 b788 b789 bae146 beluga citation crj700 crj900 cs100 cs300 e170 e190 heli pa28 q400'.split(' '))
const gitPackages=new Set(['737-MAX','A320neo','E-jet-family','c172p'])
const ejets=new Set(['e170','e175','e190','e195'])
const unique=items=>Array.from(new Set(items))

export function licenseIndex(catalog,details,kits,fleet,ga,profiles){
 const byPath=new Map(Object.entries(details.aircraft).map(([id,e])=>[e.path,id]))
 const frames=hangarIndex(catalog,details,kits)
 return frames.map(frame=>{
  const variants=frame.variants.map(v=>{
   const {key,detail,id,op}=v
   const mesh=detail?'fleet/'+detail.path:'models/'+key+'.glb'
   const gear=!detail&&gears[key]?'mechanisms/gear/'+key+'.glb':null
   const origins=[],photos=[],notes=[]
   const add=(name,url,license,role='Exterior')=>origins.push({name,url,license,role})
   let record,review=false
   if(detail){
    const original=byPath.get(detail.path)
    const source=fleet.aircraft[original], pack=fleet.packages[source.credits]
    record='/fleet/credits.json'
    if(!pack.sources.length)throw Error('No sources for '+original)
    for(const s of pack.sources){
     const revision=s.rev?.replace(/^tree\s+/,'')
     if(revision&&!/^[a-f0-9]{40}$/.test(revision))throw Error('Missing tree for '+s.id)
     const url=revision&&s.url.startsWith('https://github.com/')?s.url+'/tree/'+revision:s.url
     if(s.licence==='cc-by-2.0'){
      photos.push({author:s.repo,page:s.url,licence:label(s.licence)})
      continue
     }
     // The package index normalizes several GPLv2 grants to “or later”.
     // Only show a later-version option when the grant is explicit.
     const version=label(s.licence)
     const grant=version==='GPLv2+'&&!s.own&&s.id!=='preparation/A350XWB'?'GPLv2':version
     add(s.repo,url,grant,'Model and paint sources')
    }
    if(pack.sources.some(s=>s.licence==='gpl-2.0-or-later'&&!s.own&&s.id!=='preparation/A350XWB')){
     notes.push('The export credits list GPLv2 or later. The source release lists GPLv2 for this package. Check the original file notices before relying on a later version.')
    }
    if(source.licence)add('LiveSFO · '+original,fleet.source,label(source.licence),'Paint source')
    photos.push(...source.photos||[])
    if(v.wrap||v.house)notes.push('This finish uses the '+original+' exterior. Credits include the underlying artwork.')
   }else{
    const model=catalog.aircraft[key],pkg=model.source
    // B772 and DH8D each also have a separate older exterior in the archive.
    const extra=ga[key==='b772er'?'B772':key.toUpperCase()]
    if(baseKeys.has(key)&&!pkg){
     record='/data/catalog.json'
     add('FlightGear via Flightradar24','https://github.com/Flightradar24/fr24-3d-models/tree/'+catalog.source,'GPLv2')
     if(key==='a320')add('FlightGear · A320 family',upstream(catalog,'A320-family'),'GPLv2')
    }else if(gitPackages.has(pkg)){
     record='/data/catalog.json'
     add('FlightGear · '+pkg,upstream(catalog,pkg),'GPLv2')
    }else if(pkg==='reference-jet-profiles'&&profiles.types[frame.type]){
     record='/data/reference-credits.json'
     add('LiveFly.net · E195-E2 tools and profiles',profiles.source,'GPLv2+','Build source')
     notes.push('3DAir reconstructed this exterior from measured sections. The GPL notice identifies the source used to build it. See the reference record for dimensions and limitations.')
    }else if(extra&&extra.package===pkg){
     record='/data/ga-credits.json'
     add('FlightGear · '+pkg,extra.source,label(extra.license))
     notes.push(...extra.credit)
     review=extra.terms?.includes('No per-directory notice')===true
     if(review)notes.push('This listing relies on the FlightGear project policy. We found no separate license in this package. Check the original terms before redistributing.')
    }else throw Error('Unmapped aircraft '+key)
    const paint=catalog.paint[key]?.[op]
    if(paint&&!v.wrap&&!v.house){
     const src=paint.source
     add(src,upstream(catalog,src),paint.license?label(paint.license):'GPLv2','Paint source')
    }
    if(gear&&ejets.has(key))add('FlightGear · E-jet-family',upstream(catalog,'E-jet-family'),'GPLv2','Landing gear')
   }
   if(gear)notes.push('3DAir fitted moving gear and door panels to this exterior.')
   if(v.wrap)add('Illustrated airline artwork','/marks/credits.json',null,'Paint and marks')
   if(v.house)add('Tokens4Humanity',terms['3DAir branding'],'3DAir branding','Project name and mark')
   const tags=unique([...origins.map(o=>o.license).filter(Boolean),...photos.map(p=>p.licence)])
   const title=[v.label,v.note||v.special,op].filter((s,i,array)=>s&&array.indexOf(s)===i).join(' · ')
   const search=[frame.name,frame.type,title,id,mesh,gear,record,...tags,...origins.map(o=>o.name),...photos.map(p=>p.author)].filter(Boolean).map(cleanName)
   return {id,title,mesh,gear,house:!!v.house,record,origins,photos,notes,tags,review,search}
  })
  return {type:frame.type,name:frame.name,editable:editable.includes(frame.type),variants}
 }).sort((a,b)=>a.name.localeCompare(b.name,'en',{numeric:true})||a.type.localeCompare(b.type))
}

export function filterIndex(index,query='',choice='all',model=null){
 const words=query.split(/\s+/).map(cleanName).filter(Boolean)
 return index.flatMap(frame=>{
  if(choice==='editable'&&!frame.editable)return []
  const variants=frame.variants.filter(v=>{
   if(model&&v.id!==model)return false
   if(choice==='photo'&&!v.photos.length||choice==='review'&&!v.review||choice==='brand'&&!v.house)return false
   if(choice==='v2'&&!v.tags.some(t=>t.startsWith('GPLv2'))||choice==='v3'&&!v.tags.includes('GPLv3'))return false
   return words.every(w=>v.search.some(term=>term.includes(w)))
  })
  return variants.length?[{...frame,variants}]:[]
 }).sort((a,b)=>Number(cleanName(b.type)===words[0])-Number(cleanName(a.type)===words[0]))
}
