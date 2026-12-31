import fs from 'node:fs'
// This is an optional local projection of FAA technical fields. An absent
// index must never interrupt the traffic feed or force a remote lookup.
let cache,checkedAt=0
function load(){
 if(Date.now()-checkedAt<60000)return cache
 checkedAt=Date.now()
 const file='.local/registry/lookup.json'
 try{
  const time=fs.statSync(file).mtimeMs
  if(cache?.time!==time)cache={time,db:JSON.parse(fs.readFileSync(file,'utf8'))}
 }catch{cache=null}
 return cache
}
export function aircraftCode(manufacturer,model){
 if(manufacturer==='Airbus'){
  const neo=/N[XY]?$/.test(model)
  if(/^A3(19|20|21)-/.test(model))return neo?'A'+model.slice(2,4)+'N':model.slice(0,4)
  if(/^A330-[239]/.test(model))return 'A33'+model[5]
  if(/^A350-9/.test(model))return 'A359'
  if(/^A350-1/.test(model))return 'A35K'
  if(/^A380-8/.test(model))return 'A388'
 }
 if(['Airbus','Bombardier'].includes(manufacturer)){
  if(/^BD-500-1A1[01]$/.test(model))return model.endsWith('0')?'BCS1':'BCS3'
 }
 if(manufacturer==='Boeing'){
  if(/^717-2/.test(model))return 'B712'
  if(/^737-(7|8|9|8200)$/.test(model))return 'B3'+model[4]+'M'
  if(/^737-10$/.test(model))return 'B3XM'
  if(/^737-[3-9][A-Z0-9]{2}/.test(model))return 'B73'+model[4]
  if(/^747-[48]/.test(model))return 'B74'+model[4]
  if(/^757-[23]/.test(model))return 'B75'+model[4]
  if(/^767-[234]/.test(model))return 'B76'+model[4]
  if(/^777-3/.test(model))return /ER$/.test(model)?'B77W':'B773'
  if(/^777-2.*LR$|^777-?F|^777-2.*F$/.test(model))return 'B77L'
  if(/^777-2/.test(model))return 'B772'
  if(/^787-(8|9|10)$/.test(model))return model.endsWith('10')?'B78X':'B78'+model[4]
 }
 // Additional type mappings cross-checked against FAA JO 7360.1K. Leave
 // ambiguous model numbers alone, e.g. FAA ERJ 170-200 does not identify
 // whether a 175 carries the long or short wing.
 if(manufacturer==='Robinson'){
  const m=/^(R22|R44|R66)(?: |$)/.exec(model)
  if(m)return m[1]
 }
 if(manufacturer==='Cirrus'&&/^(SR20|SR22|SR22T|SF50)$/.test(model))return model==='SR22T'?'S22T':model
 if(manufacturer==='Diamond'){
  const m=/^DA ?(40|42|62)(?:$| |-)/.exec(model)
  if(m)return 'DA'+m[1]
 }
 if(manufacturer==='HondaJet'&&model==='HA-420')return 'HDJT'
 if(manufacturer==='Bell'){
  if(/^206[BL](?:-|$)/.test(model))return 'B06'
  if(model==='407')return 'B407'
 }
 if(manufacturer==='Cessna'||manufacturer==='Textron'){
  const m=/^(150|152|172|180|182|195|208|210|310|421|750)[A-Z]?$/.exec(model)
  if(m)return 'C'+m[1]
 }
 if(manufacturer==='Piper'){
  if(/^PA-23-(150|160)$/.test(model))return 'PA23'
  if(/^PA-24-(180|250|260|400)$/.test(model))return 'PA24'
  if(/^PA-28-(140|150|151|160|161|180|181)$/.test(model))return 'P28A'
  if(/^PA-32R-30[01]$/.test(model))return 'P32R'
 }
 if(manufacturer==='Embraer'||manufacturer==='Yabora'){
  if(model==='EMB-145XR')return 'E45X'
  if(/^EMB-145(?:EP|LR|ER|MP|LU)?$/.test(model))return 'E145'
  if(/^EMB-135(?:ER|LR)?$/.test(model))return 'E135'
  if(model==='EMB-500')return 'E50P'
  if(model==='EMB-505')return 'E55P'
  if(/^ERJ 170-100/.test(model))return 'E170'
  if(/^ERJ 190-100/.test(model))return 'E190'
  if(/^ERJ 190-200/.test(model))return 'E195'
 }
 if(manufacturer==='Bombardier'||manufacturer==='De Havilland'){
  const dh=/^DHC-8-([1234])\d\d$/.exec(model)
  if(dh)return 'DH8'+'ABCD'[Number(dh[1])-1]
 }
 return ''
}
export function lookupRegistration(id,reg,call='',db=load()?.db){
 if(!db||!/^A[A-F0-9]{5}$/.test(id)||!/^N[1-9][0-9]{0,4}[A-Z]{0,2}$/.test(reg))return null
 const row=db.fleet[id]
 if(!row||row[0]!==reg)return null
 const [manufacturer,model]=db.models[row[1]]
 const approved=/^DAL\d/.test(call)?db.delta[id]:null
 const equipment=db.engines[row[2]]
 return {reg,manufacturer,model,code:aircraftCode(manufacturer,model),year:row[3],asOf:db.date,
  engine:equipment,...(approved?{ship:approved[0],listedEngine:approved[1],museum:approved[2],page:approved[3]}:{})}
}
const siblings=[['A319','A19N'],['A320','A20N'],['A321','A21N'],['B737','B37M','B738','B38M','B739','B39M','B3XM'],['B772','B77L'],['B773','B77W'],['A332','A333','A339'],['B762','B763','B764'],['B788','B789','B78X'],['BCS1','BCS3']]
export function reconcileFlight(f){
 const brazil=lookupBrazil(f)
 if(brazil)return {...f,equipment:brazil}
 const info=lookupRegistration(f.id,f.reg,f.call)
 const type=info?.code
 if(!type||f.type===type||f.type&&!siblings.some(set=>set.includes(f.type)&&set.includes(type)))return f
 return {...f,reportedType:f.type,type}
}

// ANAC publishes a type and registration, without individual Mode S codes.
// Require the national address block, complete mark and exact reported type.
// Leave the feed unchanged on any mismatch, and never infer a brand here.
let brCache,brChecked=0
function brazilRegistry(){
 if(Date.now()-brChecked<60000)return brCache?.db
 brChecked=Date.now()
 const file='.local/registry/br.json'
 try{
  const time=fs.statSync(file).mtimeMs
  if(brCache?.time!==time)brCache={time,db:JSON.parse(fs.readFileSync(file,'utf8'))}
 }catch{brCache=null}
 return brCache?.db
}
export function lookupBrazil(f){
 if(!/^E[4-7][A-F0-9]{4}$/.test(f.id)||!/^P[PRSTU]-[A-Z]{3}$/.test(f.reg)||!f.type)return null
 const db=brazilRegistry()
 const row=db?.fleet?.[f.reg]
 if(!row||row[0]!==f.type)return null
 const [code,manufacturer,model,year]=row
 return {reg:f.reg,manufacturer,model,year,code,asOf:db.date,agency:'ANAC'}
}
