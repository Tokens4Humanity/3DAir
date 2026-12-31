import {houseId,houseLayout} from './house-layout.js'
import {wraps,findWrap} from './wrap-index.js'
import {fleet,typeInfo,airlines} from './catalog.js'
import {resolveModel,requestType} from './model-options.js'
import table from './type-data.json' with {type:'json'}

const specials={
 'a35k-philippine-airlines-85-years':'85th anniversary',
 'b738-current-american-aircal':'AirCal',
 'b738-current-united-star-alliance':'Star Alliance',
 'a320-united-friend-ship':'Friend Ship',
 'a320-dal-rb':'Alternate paint',
 'a320-delta':'Alternate exterior',
 'a320-jetblue':'Alternate exterior'
}
export const cleanName=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'')
function nameFor(key,op,kitNames){
 const name=kitNames?.[key]?.[op]
 const main=airlines[op]||name||op
 return main===op&&name?name:main
}
function makeFrame(type,name){return {type,name,variants:[],terms:[type,name]}}
export function hangarIndex(lib,hd,names={}){
 const byType=new Map(Object.entries(fleet).map(([type,[,name]])=>[type,makeFrame(type,name)]))
 const legacy=Object.fromEntries(Object.entries(fleet).map(([type,[key]])=>[key,type]))
 Object.assign(legacy,{b772:'B772',q400:'DH8D'})
 const add=(frame,variant)=>{
  const {key,op,label,description,detail}=variant
  frame.terms.push(key,op,label,description,detail?.label)
  frame.variants.push(variant)
 }
 for(const [key,model] of Object.entries(lib.aircraft)){
  const type=legacy[key],frame=byType.get(type)
  if(!frame)throw Error('Missing ICAO type for '+key)
  const original=typeInfo(type).key!==key
  const base={key,type,model,profile:!!model.profiles,original}
  add(frame,{...base,id:key,label:original?'Original exterior':'Base finish',plain:true})
  const options=new Set([...Object.keys(lib.paint[key]||{}),...Object.keys(model.profiles||{})])
  for(const op of options){
   const paint=lib.paint[key]?.[op]
   const historical=!!paint?.historical
   const displayOnly=!!paint?.displayOnly
   add(frame,{...base,id:key+'/'+op,op,label:nameFor(key,op,names),paint:op,engine:paint?.engine,coat:model.profiles?.[op],
    description:names[key]?.[op]||paint?.description,historical,displayOnly})
  }
 }
 for(const [id,detail] of Object.entries(hd.aircraft)){
  const {type,op}=detail
  if(!byType.has(type))byType.set(type,makeFrame(type,typeInfo(type).name))
  const frame=byType.get(type)
  add(frame,{id,key:detail.af,type,op,detail,paint:op,description:specials[id]||detail.label,
   label:airlines[op]||op,special:specials[id],cargo:/freight|\dF\b/i.test(detail.label)})
 }
 for(const {type,op} of wraps){
  const v=findWrap(type,op,hd,lib)
  if(!v)continue
  add(byType.get(type),{...v,op,type,label:airlines[op]||op,model:lib.aircraft[v.key],description:'3DAir illustrated airline paint',
   cargo:type==='B748'})
 }
 // Keep the 3DAir finish selectable on the same assembly used in Air.
 // It carries no operator code and cannot become a real airline match.
 const library={...lib,detail:hd}
 for(const frame of byType.values()){
  const normal=resolveModel({type:frame.type,reg:'',call:''},library)
  const addHouse=(base,original=false)=>{
   if(!houseLayout(base))return
   add(frame,{type:frame.type,key:base.key,id:houseId(base),detail:base.detail,profile:base.profile,
    model:lib.aircraft[base.key],house:true,paint:null,original,label:'3DAir livery',description:'3DAir illustrated house livery'})
  }
  if(normal.detail)addHouse(normal)
  for(const v of frame.variants.filter(v=>v.plain))addHouse(v,!!normal.detail||v.original)
 }
 const cmp=(a,b)=>a.localeCompare(b,'en',{numeric:true})
 const frames=Array.from(byType.values()).sort((a,b)=>cmp(a.name,b.name))
 for(const frame of frames){
  const rank=v=>v.original?5:v.displayOnly?4:v.plain?0:v.house ? .5 : v.special?3:v.wrap||v.detail||v.profile||v.key==='a320'&&v.op==='DAL'?1:2
  frame.variants.sort((a,b)=>rank(a)-rank(b)||cmp(a.label,b.label)||cmp(a.id,b.id))
  const matches=new Set()
  for(const v of frame.variants){
   v.note=v.original?'Original conversion':v.special|| (v.historical?'Historic':v.displayOnly?'Archive':v.cargo?'Freighter':matches.has(v.op)&&v.op?'Alternate kit':'')
   v.search=[v.op,v.label,v.key,v.description,v.id,v.note].filter(Boolean).map(cleanName)
   matches.add(v.op)
  }
  frame.search=frame.terms.filter(Boolean).map(cleanName)
  frame.primary=frame.variants.find(v=>v.op==='DAL'&&!v.displayOnly&&!v.original)||frame.variants.find(v=>v.op&&!v.displayOnly&&!v.original)||frame.variants.find(v=>v.house&&!v.original)||frame.variants[0]
 }
 return frames
}
export function lookup(frames,search){
 const words=String(search).split(/\s+/).map(cleanName).filter(Boolean)
 return frames.flatMap(frame=>{
  const main=[frame.type,frame.name].map(cleanName)
  const rest=words.filter(w=>!main.some(a=>a.includes(w)))
  if(!rest.length)return [{frame,match:null}]
  const match=frame.variants.find(v=>rest.every(w=>v.search.some(a=>a.includes(w))))
  return match?[{frame,match}]:[]
 }).sort((a,b)=>Number(cleanName(b.frame.type)===words[0])-Number(cleanName(a.frame.type)===words[0]))
}
// Use the same assembly and neutral finish as the flight renderer. Prefer
// the house variant so toggling paint never reveals a donor airline.
export function assemblyFor(frames,id){
 const frame=frames.find(f=>f.type===id.renderType)
 const variant=frame?.variants.find(v=>v.house&&v.id===houseId(id))||
  frame?.variants.find(v=>id.detail?v.detail?.path===id.detail.path&&!v.wrap:v.key===id.key&&v.plain)
 return variant?{frame,variant,base:!variant.house}:null
}
export function suggestedExterior(frames,lib,input){
 const query=cleanName(input)
 const type=requestType(query.toUpperCase())
 if(frames.some(f=>f.type===type))return
 const resolve=code=>resolveModel({type:code,reg:'',id:'',call:''},lib)
 let id=type==='UNKNOWN'?null:resolve(type)
 // Only infer a type from text if it includes a model number and has a
 // unique match. Never log the query itself or pick a type for a brand.
 if(!id?.key&&query.length>=4&&/\d/.test(query)){
  const matched=Object.keys(table.names).filter(code=>cleanName(table.names[code]).includes(query))
  if(matched.length===1)id=resolve(matched[0])
 }
 if(!id?.approx||!id.key)return
 const choice=assemblyFor(frames,id)
 if(choice)return {...choice,id}
}
export function fromParams(frames,p){
 const named=p.get('model')
 const key=p.get('airframe')?.toLowerCase()
 const type=p.get('type')?.toUpperCase()
 const paint=p.get('paint')?.toUpperCase()
 const frame=frames.find(f=>named&&f.variants.some(v=>v.id===named))||
  frames.find(f=>key&&f.variants.some(v=>!v.detail&&v.key===key))||frames.find(f=>f.type===type)||frames.find(f=>f.type==='A320')||frames[0]
 // Request history knows the replacement type but has no operator.
 const substitute=p.has('for')&&!named&&!key&&!paint
 const neutral=substitute&&(frame.variants.find(v=>v.house&&!v.original)||frame.variants.find(v=>v.plain))
 const variant=neutral||frame.variants.find(v=>v.id===named)||frame.variants.find(v=>v.key===key&&!v.detail&&v.op===paint)||
  frame.variants.find(v=>v.op&&v.op===paint)||frame.primary
 return {frame,variant,base:paint==='OFF'||p.get('base')==='1'||!!variant.plain}
}
