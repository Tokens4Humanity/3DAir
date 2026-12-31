import table from './type-data.json' with {type:'json'}
import {fleet,identity,typeInfo} from './catalog.js'

// The FAA describes the airframe class, number and kind of engines,
// weight class and wake category. Rank within that class, then compare
// measured span and length where both are published in the ACD.
const specs=new Map()
for(const [group,list] of Object.entries(table.groups)){
 const [,kind,count,motor,weight,wake]=group.match(/^(.)(\d+|C)(.)(.)(.)$/)
 const spec={kind,count:Number(count)||1,motor,weight:'SMLHJ'.indexOf(weight),wake}
 for(const code of list.split(' '))specs.set(code,spec)
}
specs.set('PA28',specs.get('P28A'))
const sizes=table.dimensions
// These passenger exteriors keep their glazing, doors and nacelles in
// base finish. Select the geometry only, with the donor paint disabled.
const reference={
 A319:'a319-delta',A320:'a320-united',A321:'a321-air-canada',A20N:'a20n-avianca',A21N:'a21n-delta',
 A332:'a332-ge-aer-lingus',A333:'a333-fiji-airways',A359:'a359-asiana',A388:'a388-british-airways',
 BCS1:'a221-delta',BCS3:'a223-air-canada',B737:'b737-southwest',B738:'b738-current-united',
 B739:'b739-united',B38M:'b38m-united',B39M:'b39m-united',B752:'b752-delta',B753:'b753-united',
 B763:'b763-united',B772:'b772-united',B788:'b788-zipair',B789:'b789-current-united',
 CRJ9:'crj900-air-canada-express'
}
function neutralDetail(type,library){
 const model=library.detail?.aircraft?.[reference[type]]
 if(model&&model.type===type)return model
}
const family=new Map()
function like(target,codes){
 for(const code of codes.split(' '))family.set(code,target)
}
// Keep recognizable design families ahead of statistical neighbours.
// These rules only select an exterior. They never assign airline paint.
like('A320','A318 A319 A321 A20N')
like('A319','A320 A19N')
like('A321','A21N')
like('A332','A306 A30B A310 A3ST A333 A338')
like('A333','A332 A339')
like('A343','A342 A345 A346')
like('A346','A343 A388')
like('A359','A35K')
like('B772','A359 B77L B773')
like('B773','B772 B77W B779')
like('B736','B731 B732 B735 B737')
like('B737','B733 B736 B738 B37M')
like('B738','B734 B739 B38M')
like('B739','B39M B3XM')
like('B744','B741 B742 B743 B74R B74S B748')
like('B748','B744')
like('B752','B753')
like('B753','B752')
like('B763','B762 B764')
like('B762','B763')
like('B788','B789')
like('B789','B788 B78X')
like('E75S','E170 E75L E175')
like('E170','E75S E190 E290')
like('E190','E195 E295 BCS1')
like('BCS1','BCS3')
like('B712','DC91 DC92 DC93 DC94 DC95 MD81 MD82 MD83 MD87 MD88 MD90 F70 F100')
like('CRJ7','CRJ2 CRJ9 CRJX')
like('CRJ9','CRJ7')
like('E145','E135 E35L E45X')
like('AT75','AT45 AT72 AT76 SB20 ATP')
like('AT45','AT43 AT44 AT46 AT75')
like('DH8B','DH8A DH8C')
like('DH8C','DH8B DH8D')
like('BE20','BE30 BE9L B350 B300 BE10 MU2 PAY1 PAY2 PAY3 PAY4')
like('B190','B99 SW4')
like('E145','J328')
like('C310','BE55 BE58 B58T BE95 PA30 PA34 PA44')
like('C421','C340 C402 C404 C414 PA31 AC68')
like('BE35','BE23 BE24 BE33 BE36 BE77')
like('C182','C77R C177 C206 T206 C207')
like('C172','C72R C175')
like('C152','C140 C150')
like('P32R','PA32 P32T PA46')
like('PC12','M600 M700')
like('TBM9','TBM7 TBM8 P46T')
like('DA40','DA20 DV20')
like('DA42','DA62')
like('SR22','COL4 C240')
like('PA18','DHC2 CC11 BL8 EFOX')
like('C208','DH3T')
like('E50P','C510 HDJT SF50')
const roughMatches=new Set('F16 F15 F18 F22 F35 T38 T45 EUFI L39 H46'.split(' '))
like('E50P','F16 F15 F18 F22 F35 T38 T45 EUFI L39')
like('C25B','C501 BE40 LJ31 LJ40 LJ45 PRM1')
like('C56X','C650 LJ60')
like('C68A','C680')
like('E545','E550')
like('GALX','G150 G280')
like('GA5C','GA6C')
like('FA50','F900 FA7X FA8X')
like('H25B','F2TH FA20')
like('B06','B407 B505 AS50 H500 EC20 EC30')
like('EC35','BK17 EC45 H135 H145')
like('S76','A109 A139 A169 A189 S92 H60 H46')
like('DA40','CH60')
like('R44','R66 R22')
like('R22','R44')
like('ASK2','GLID')
like('EC35','UHEL')
like('ECHO','ULAC')
like('R22','GYRO')

const blocked=new Set(['TWR','GND','BALL','SHIP','PARA'])
const knownTargets=['C172','C310','C208','BE20','C25B','E145','E170','A320','B763','EC35','B06','R44',...Object.keys(fleet)]
const pool=Array.from(new Set(knownTargets)).filter(code=>specs.has(code))
const ordering=new Map()
function ranked(code){
 if(ordering.has(code))return ordering.get(code)
 const a=specs.get(code)
 if(!a)return []
 const source=sizes[code]
 const score=type=>{
  const b=specs.get(type),dest=sizes[type]
  const silhouette=source&&dest?Math.abs(Math.log(source[0]/dest[0]))+Math.abs(Math.log(source[1]/dest[1])):(source ? .45 : 0)
  return (a.motor===b.motor?0:14)+Math.abs(a.count-b.count)*2+Math.abs(a.weight-b.weight)*3+
   (a.wake===b.wake?0:.65)+silhouette*4
 }
 const kind=['G','V'].includes(a.kind)?'H':a.kind
 const result=pool.filter(t=>specs.get(t).kind===kind&&t!==code).sort((a,b)=>score(a)-score(b))
 ordering.set(code,result)
 return result
}
function categoryModel(f){
 const cat=f.category||''
 // Do not turn ground vehicles, obstacles, parachutists or balloons into jets.
 if(/^C[1-7]$|^B[2367]$/.test(cat))return
 if(cat==='A7')return 'EC35'
 if(cat==='B1')return 'ASK2'
 if(cat==='B4')return 'ECHO'
 if(cat==='A1')return f.gs>220?'TBM9':'C172'
 if(cat==='A2')return f.gs>270?'C56X':'BE20'
 if(cat==='A3')return 'A320'
 if(cat==='A4')return 'B752'
 if(cat==='A5')return 'B763'
 if(cat==='A6')return 'E50P'
 if(!(f.gs>0))return
 return f.gs<165?'C172':f.gs<265?'BE20':'A320'
}
function* candidates(code,f){
 if(blocked.has(code))return
 const preferred=family.get(code)
 if(preferred&&(!specs.has(code)||!specs.has(preferred)||specs.get(code).kind===specs.get(preferred).kind))yield preferred
 yield* ranked(code)
 if(!specs.has(code)){
  const byCategory=categoryModel(f)
  if(byCategory){yield byCategory;yield* ranked(byCategory)}
 }
}
export function aircraftName(type){
 if(!type||type==='UNKNOWN'||type==='ZZZZ')return 'Unknown type'
 const info=typeInfo(type)
 return info.key?info.name:table.names[type]||type
}
function neutral(id,renderType,library,detail){
 const {type,name,airline,op,brand,corrected}=id
 const key=detail?.af||fleet[renderType]?.[0]
 if(!key||!detail&&!library.aircraft?.[key])return
 const approx=type!==renderType
 return {type,name,op,brand,airline,corrected,key,detail,renderType,approx,paint:null,verified:false,
  base:aircraftName(renderType),profile:!detail&&!!library.aircraft[key]?.profiles,
  estimate:approx&&(roughMatches.has(type)||!specs.has(type)&&!family.has(type)&&!typeInfo(type).approx||specs.get(type)?.kind==='V'||specs.get(type)?.kind==='G')}
}
export function resolveModel(f,library){
 const chosen=identity(f,library)
 if(chosen.key){
  const renderType=chosen.approx?chosen.baseType:chosen.type
  const detail=!chosen.paint&&!chosen.detail&&neutralDetail(renderType,library)
  if(detail)return {...chosen,renderType,detail,key:detail.af,adapted:false,verified:false,profile:false}
  return {...chosen,renderType}
 }
 chosen.name=aircraftName(chosen.type)
 for(const type of candidates(chosen.type,f)){
  const model=neutral(chosen,type,library,neutralDetail(type,library))
  if(model)return model
 }
 return chosen
}
export function modelNotice(id){
 if(!id.key)return 'No suitable 3D model is available.'
 if(id.approx){
  const reason=id.recovered&&!id.missingModel?'Couldn’t load the '+id.type+' exterior.':id.estimate?'No exact match.':'Exact model unavailable.'
  return reason+' Showing '+id.base+' ('+id.renderType+')'+(id.estimate?' as an estimate.':'.')
 }
 if(id.recovered)return 'Original file unavailable. Showing another '+id.name+' exterior.'
 return ''
}
export const requestType=code=>typeof code==='string'&&/^[A-Z0-9]{1,4}$/.test(code)?code:'UNKNOWN'
// One aggregate per deliberate selection. A family stand-in is a model
// request even when its own kit includes the requested airline's paint.
export function selectionGap(id,{shown=true,failed=false}={}){
 const type=requestType(id.type)
 const rendered=shown&&id.key?id.renderType||id.type:''
 const kind=type==='UNKNOWN'||type==='ZZZZ'?'unknown':
  !id.key||id.missingModel||id.approx&&!id.recovered?'model':
  failed||id.recovered?'load':
  !id.paint&&/^[A-Z]{3}$/.test(id.brand||'')?'paint':null
 if(!kind)return null
 return {kind,type,shown:rendered,brand:kind==='paint'?id.brand:''}
}
export function sendSelection(id,options){
 const entry=selectionGap(id,options)
 if(!entry)return
 fetch('/api/model-requests',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(entry),keepalive:true})
  .then(r=>{if(!r.ok)throw Error()}).catch(()=>console.warn('Could not save this aircraft request.'))
}
function* alternatives(id,f,library){
 const type=id.renderType||id.type
 // A missing airline file does not require changing to another aircraft.
 if(id.wrap)yield neutral(id,type,library,id.detail)
 const cargo=d=>/freight|cargo|\dF\b/i.test(d?.label||'')
 const detailed=Object.values(library.detail?.aircraft||{}).find(d=>
  d.type===type&&d.path!==id.detail?.path&&cargo(d)===cargo(id.detail))
 if(detailed)yield neutral(id,type,library,detailed)
 if(id.detail||id.wrap)yield neutral(id,type,library)
 const alternate={B772:'b772',DH8D:'q400'}[type]
 if(alternate&&library.aircraft?.[alternate])yield {...neutral(id,type,library),key:alternate,profile:false}
 if(alternate&&id.key===alternate)yield neutral(id,type,library)
 for(const code of candidates(type,f)){
  const detail=neutralDetail(code,library)
  if(detail)yield neutral(id,code,library,detail)
  yield neutral(id,code,library)
 }
}
function assetKey(m){return m.wrap?m.id:(m.detail?.path||m.key)}
// Keep retries inside the aircraft loader. A terrain, GPU or token failure
// must never be treated as evidence that an aircraft is absent.
export async function loadExterior(air,f,id,library,valid){
 const tried=new Set([assetKey(id)])
 let cause
 try{
  if(!await air.load(id.approx?{...f,reg:''}:f,id)||!valid())return
  return id.paint&&(air.house||air.hasPaint===false)?{...id,paint:null,verified:false,paintMissing:true}:id
 }catch(e){if(!valid())return;cause=e}
 for(const alt of alternatives(id,f,library)){
  if(!valid())return
  if(!alt||tried.has(assetKey(alt)))continue
  tried.add(assetKey(alt))
  try{
   if(!await air.load(alt.approx?{...f,reg:''}:f,alt)||!valid())return
   return {...alt,recovered:true,missingModel:id.approx}
  }catch{if(tried.size>=4)break}
 }
 throw new Error('Aircraft exterior unavailable',{cause})
}
