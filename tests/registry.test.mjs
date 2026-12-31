import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {lookupRegistration,aircraftCode,reconcileFlight} from '../server/registry.mjs'
const source='.local/registry/lookup.json'
const opts={skip:!fs.existsSync(source)&&'Local FAA projection unavailable'}
test('the designator parser distinguishes new and prior generation types',()=>{
 const codes=[['A320-212','A320'],['A321-271NX','A21N'],['A319-153N','A19N'],['A330-941','A339'],['A350-1041','A35K'],['A320-251N','A20N'],['737-8','B38M'],['737-800','B738'],['737-8200','B38M'],['737-9','B39M'],['737-9ER','B739'],['717-200','B712'],['777-300ER','B77W'],['777-300','B773'],['777-200LR','B77L'],['787-10','B78X']]
 for(const [model,code] of codes)assert.equal(aircraftCode(model.startsWith('A')?'Airbus':'Boeing',model),code,model)
 assert.equal(aircraftCode('Unknown','737-8'),'')
})
test('unrelated registrations, reference history and overbroad designators cannot change a flight',opts,()=>{
 const f={id:'A4000F',reg:'N357NW',call:'DAL988',type:'A320'}
 const info=lookupRegistration(f.id,f.reg,f.call)
 assert.equal(info.ship,'3257');assert.equal(info.listedEngine,'CFM56-5A3')
 assert.equal(info.model,'A320-212');assert.equal(info.year,1998)
 assert.equal(lookupRegistration(f.id,'N335NW',f.call),null)
 assert.equal(lookupRegistration('000000',f.reg,f.call),null)
 assert.equal(lookupRegistration(f.id,f.reg,'UAL988').ship,undefined)
 assert.equal(lookupRegistration('~A4000F',f.reg,f.call),null)
 for(const x of [f,{...f,type:'C172'},{...f,type:'A20N',id:'A4000E'}])assert.equal(reconcileFlight(x),x)
})
test('discrepancies in captured 737 reports resolve only with matching IDs',opts,()=>{
 for(const [id,reg,call,type,correct] of [['A12403','N17272','UAL2070','B37M','B38M'],['A12BBB','N17496','UAL1992','','B39M'],['AC536C','N8934Q','SWA2937','B738','B38M']]){
  const f={id,reg,call,type}
  const out=reconcileFlight(f)
  assert.equal(out.type,correct);assert.equal(out.reportedType,type)
  assert.equal(f.type,type);assert.equal(reconcileFlight({...f,reg:'N1'}).type,type)
 }
})
test('projection contains only the declared equipment and model columns',opts,()=>{
 const r=JSON.parse(fs.readFileSync(source))
 const summary=JSON.parse(fs.readFileSync('public/data/registry.json'))
 assert.equal(Object.keys(r.fleet).length,summary.indexed)
 assert.equal(Object.keys(r.delta).length,summary.museumCrossChecks)
 assert.deepEqual(Object.keys(r).sort(),['date','delta','engines','fleet','models'])
 for(const [code,row] of Object.entries(r.fleet)){
  assert.match(code,/^A[A-F0-9]{5}$/);assert.equal(row.length,4)
  assert.ok(r.models[row[1]]&&(!row[2]||r.engines[row[2]]))
  assert.ok(!row[3]||Number.isInteger(row[3]))
 }
})
test('ANAC adds only type-confirmed metadata, never rewrites types or infers paint',{skip:!fs.existsSync('.local/registry/br.json')},()=>{
 const f={id:'E4A526',reg:'PS-LBR',type:'A21N',call:'TAM4001'}
 const checked=reconcileFlight(f)
 assert.equal(checked.equipment.agency,'ANAC')
 assert.equal(checked.equipment.model,'A321-271NX')
 assert.equal(checked.equipment.year,2026)
 assert.equal(checked.type,f.type)
 assert.equal(checked.paint,undefined)
 for(const bad of [{...f,type:'A321'},{...f,type:''},{...f,id:'A4000F'},{...f,id:'~E4A526'},{...f,reg:'PSLBR'}])assert.equal(reconcileFlight(bad),bad)
 const db=JSON.parse(fs.readFileSync('.local/registry/br.json'))
 const src=JSON.parse(fs.readFileSync('public/data/br-registry.json'))
 assert.equal(Object.keys(db.fleet).length,src.records)
 for(const row of Object.values(db.fleet))assert.equal(row.length,4)
})
test('general aviation and regional model rules avoid guessing an ambiguous airframe',()=>{
 for(const [make,model,code]of [
  ['Robinson','R22 BETA II','R22'],['Robinson','R44 II','R44'],['Robinson','R220',''],
  ['Cessna','180K','C180'],['Cessna','172SP',''],['Cessna','172S','C172'],['Cessna','T210N',''],
  ['Piper','PA-23-160','PA23'],['Piper','PA-23-250',''],['Piper','PA-28-161','P28A'],
  ['Cirrus','SR22T','S22T'],['Diamond','DA 40 NG','DA40'],['Bombardier','DHC-8-402','DH8D'],
  ['Embraer','ERJ 170-200 LR',''],['Embraer','ERJ 170-100 LR','E170'],['Embraer','EMB-145XR','E45X'],
  ['Embraer','ERJ 190-200 IGW','E195'],['Bell','206L-4','B06'],['Other','HA-420','']
 ])assert.equal(aircraftCode(make,model),code,make+' '+model)
})
