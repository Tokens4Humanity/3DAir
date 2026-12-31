import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile,mkdtemp,rm} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {resolveModel,modelNotice,loadExterior,selectionGap} from '../src/model-options.js'
import {modelRequests} from '../server/model-requests.mjs'
import {propulsion} from '../src/engine-mix.js'
import {fleet} from '../src/catalog.js'
import {studioURL} from '../src/library-link.js'
import {hangarIndex,fromParams,suggestedExterior} from '../src/hangar-index.js'
import {Track,displayedAltitude,greatCircle,predictionWindow,project,plausibleRoute} from '../src/motion.js'
import {localHeights} from '../server/runways.mjs'
import data from '../src/type-data.json' with {type:'json'}
const read=async s=>JSON.parse(await readFile('public/data/'+s+'.json'))
const lib={...await read('catalog'),detail:await read('detail'),tails:await read('tails')}
const f=(await read('rpa5753')).points[0],last=(await read('ual441')).points.at(-1)
const stub=type=>({type,id:'000123',reg:'',call:'',gs:195})
test('United 767-400ER uses its own paint in Air mode and in the library',()=>{
 const report={type:'B764',call:'UAL885',reg:'N76065',id:'AA44D0'}
 const id=resolveModel(report,lib)
 assert.equal(id.renderType,'B764')
 assert.equal(id.key,'b764')
 assert.equal(id.airline,'United Airlines')
 assert.equal(id.paint,'UAL')
 assert.equal(id.approx,false)
 assert.equal(id.verified,true)
 assert.equal(selectionGap(id),null)
 const link=new URL(studioURL(id,report.reg,{painted:true},lib.detail),'http://localhost')
 const {frame,variant,base}=fromParams(hangarIndex(lib,lib.detail),link.searchParams)
 assert.equal(frame.type,'B764')
 assert.equal(variant.id,'b764/UAL')
 assert.equal(link.searchParams.get('reg'),'N76065')
 assert.ok(!base)
 const other=resolveModel({...report,call:'UAL356',reg:'N76064',id:'A00001'},lib)
 assert.equal(other.paint,'UAL')
 assert.equal(other.verified,false)
 assert.equal(resolveModel({...report,call:'DAL885'},lib).paint,'DAL')
 assert.equal(resolveModel({...report,type:'B763'},lib).detail.af,'b763')
 assert.equal(resolveModel({...report,call:'ZZZ885'},lib).paint,null)
 const failed=selectionGap({...id,paint:null,paintMissing:true})
 assert.deepEqual(failed,{type:'B764',kind:'paint',shown:'B764',brand:'UAL'})
})
test('JetBlue N708JB keeps its A320 paint and registration in the studio link',()=>{
 const report={type:'A320',call:'JBU1245',reg:'N708JB',id:'A97310'}
 const id=resolveModel(report,lib)
 assert.equal(id.renderType,'A320')
 assert.equal(id.paint,'JBU')
 assert.equal(id.verified,true)
 assert.equal(id.approx,false)
 assert.equal(selectionGap(id),null)
 const link=new URL(studioURL(id,report.reg,{painted:true},lib.detail),'http://localhost')
 assert.equal(link.searchParams.get('model'),'a320-jbu-rb')
 assert.equal(link.searchParams.get('reg'),'N708JB')
 for(const change of [{reg:''},{id:'AAAAAA'},{type:'A321'},{call:'UAL1245'}]){
  assert.equal(resolveModel({...report,...change},lib).verified,false)
 }
})
test('E170 with a confirmed tail keeps its exact shape and Delta Connection finish',()=>{
 const id=resolveModel(f,lib)
 assert.equal(id.renderType,'E170')
 assert.equal(id.approx,false)
 assert.equal(id.key,'e170')
 assert.ok(id.verified&&id.paint==='DAL')
 assert.equal(selectionGap(id),null)
 for(const change of [{reg:''},{id:'A00000'},{call:'SKW5'}]){
  const other=resolveModel({...f,...change},lib)
  assert.equal(other.paint,null)
  assert.equal(selectionGap(other).kind,'paint')
 }
})
test('aircraft selection separates a real model, a related model, a class match and unknown traffic',()=>{
 for(const type of [...Object.keys(fleet),'A339','CRJ2','E295','B78X','E75L','A35K']){
  const id=resolveModel(stub(type),lib)
  assert.equal(id.approx,false,type)
  assert.equal(id.renderType,type)
  assert.equal(modelNotice(id),'')
  assert.equal(selectionGap(id),null)
 }
 for(const [type,shown,engine] of [['B733','B737','jet'],['B350','BE20','turboprop'],['E290','E190','jet'],['R66','R44','rotor'],['LJ40','C25B','jet'],['A139','S76','rotor'],['C414','C421','prop'],['GLID','ASK2','glider'],['CH60','DA40','prop'],['H60','S76','rotor']]){
  const id=resolveModel(stub(type),lib)
  assert.ok(id.key&&id.approx&&id.base,type)
  assert.equal(id.renderType,shown,type)
  assert.equal(propulsion(id.renderType),engine)
  assert.match(modelNotice(id),/Exact model unavailable/)
  assert.deepEqual(selectionGap(id),{kind:'model',type,brand:'',shown})
 }
 const missing=resolveModel({...stub(''),category:'A7'},lib)
 assert.equal(missing.renderType,'EC35')
 assert.equal(selectionGap(missing).kind,'unknown')
 assert.match(modelNotice(missing),/estimate/)
 for(const type of ['BALL','TWR','SHIP','PARA'])assert.equal(resolveModel(stub(type),lib).key,null)
})
test('every classified type resolves to a real local exterior, without substituting a jet for a rotorcraft',()=>{
 let count=0
 const classes=new Map(Object.entries(data.groups).flatMap(([spec,codes])=>codes.split(' ').map(code=>[code,spec[0]])))
 const frames=hangarIndex(lib,lib.detail)
 for(const [spec,row] of Object.entries(data.groups))for(const type of row.split(' ')){
  count++
  const id=resolveModel(stub(type),lib)
  assert.ok(id.detail||lib.aircraft[id.key],type)
  if(spec.startsWith('H'))assert.equal(propulsion(id.renderType),'rotor',type)
  if(spec.startsWith('F'))assert.notEqual(classes.get(id.renderType),'H',type)
  if(id.approx)assert.equal(suggestedExterior(frames,lib,type)?.frame.type,id.renderType,type)
  if(id.approx)assert.ok(modelNotice(id)&&id.type===type&&id.renderType!==type,type)
 }
 assert.equal(count,2699)
})
test('the library preserves the true type on links to substitutes and suppresses real registration marks',()=>{
 const frames=hangarIndex(lib,lib.detail)
 for(const code of ['B350','AS50','E290','LJ45','H60']){
  const choice=suggestedExterior(frames,lib,code.toLowerCase())
  const house=code==='E290'||code==='LJ45'
  assert.ok(house?choice.variant.house:choice.variant.plain,code)
  assert.equal(choice.base,!house)
  const q=new URL(studioURL(choice.id,'N123AB',{painted:house,house},lib.detail),'http://localhost').searchParams
  assert.equal(q.get('for'),code)
  assert.equal(q.get('reg'),'')
  assert.equal(fromParams(frames,q).variant.id,choice.variant.id)
 }
 for(const q of ['A320','A35K','E170','TWR','NO SUCH MODEL',''])assert.equal(suggestedExterior(frames,lib,q),undefined)
})
test('a paint failure does not replace an otherwise valid exterior',async()=>{
 const air={load:async()=>true,hasPaint:false}
 const result=await loadExterior(air,f,resolveModel(f,lib),lib,()=>true)
 assert.equal(result.renderType,'E170')
 assert.equal(result.paint,null)
 assert.equal(result.paintMissing,true)
 assert.equal(selectionGap(result).kind,'paint')
})
test('detailed stand-ins keep the source type, suppress donor paint and can be found by a specific name',()=>{
 const frames=hangarIndex(lib,lib.detail)
 for(const [name,type] of [['Learjet 45','LJ45'],['King Air 350','B350'],['AS350','AS50'],['H125','AS50']]){
  assert.equal(suggestedExterior(frames,lib,name).id.type,type)
 }
 for(const query of ['Learjet','King Air','Boeing 737','Delta Air Lines'])assert.equal(suggestedExterior(frames,lib,query),undefined)
 for(const type of 'A319 A320 A321 A20N A21N A332 A333 A359 A388 BCS1 BCS3 B737 B738 B739 B38M B39M B752 B753 B763 B772 B788 B789 CRJ9'.split(' ')){
  const model=resolveModel({...stub(type),call:'XYZ994'},lib)
  assert.equal(model.detail?.type,type)
  assert.equal(model.paint,null)
  assert.equal(selectionGap(model).kind,'paint')
  assert.doesNotMatch(model.detail.label,/freight|cargo|\dF\b/i)
 }
 const choice=suggestedExterior(frames,lib,'B733')
 assert.equal(choice.variant.id,'hd-b737-3dair')
 assert.equal(choice.base,false)
 assert.equal(fromParams(frames,new URLSearchParams({type:'B737',for:'B733'})).variant,choice.variant)
 const q=new URL(studioURL(choice.id,'N123AB',{house:true,painted:false},lib.detail),'http://localhost').searchParams
 assert.equal(q.get('for'),'B733')
 assert.equal(q.get('base'),'1')
 assert.equal(q.get('reg'),'')
 assert.equal(fromParams(frames,q).variant.id,choice.variant.id)
 assert.equal(choice.id.detail.type,'B737')
 assert.equal(choice.id.paint,null)
})
test('a broken exterior keeps the actual aircraft identity, retries the same type first and never borrows a livery',async()=>{
 const ua=(await read('ual441')).points[0]
 const original=resolveModel(ua,lib)
 assert.ok(original.detail)
 let calls=[]
 const air={load:async(f,id)=>{calls.push(id);if(calls.length===1)throw Error('Missing model');return true}}
 let next=await loadExterior(air,ua,original,lib,()=>true)
 assert.ok(next.recovered&&!next.approx&&next.renderType==='B763')
 assert.equal(next.paint,null)
 assert.equal(selectionGap(next).kind,'load')
 assert.equal(calls.length,2)
 calls=[]
 next=await loadExterior(air,f,resolveModel(f,lib),lib,()=>true)
 assert.ok(next.recovered&&next.approx&&next.renderType==='E75S')
 assert.equal(next.type,'E170')
 assert.ok(!next.paint&&next.airline.includes('Republic'))
 assert.equal(selectionGap(next).kind,'load')
 calls=[]
 assert.equal(await loadExterior(air,f,resolveModel(f,lib),lib,()=>false),undefined)
 assert.equal(calls.length,1)
 let attempts=0
 await assert.rejects(loadExterior({load:()=>{attempts++;throw Error('Missing')}},f,resolveModel(f,lib),lib,()=>true),/Aircraft exterior unavailable/)
 assert.equal(attempts,4)
})
test('request totals survive reopening, keep similar substitutions grouped and reject private data',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'3dair-models-')),file=join(dir,'history.sqlite')
 const store=modelRequests(file)
 try{
  const request=selectionGap(resolveModel(stub('B350'),lib))
  assert.equal(store.record(request),true)
  for(const field of ['reg','call','lat','id','user','extra'])assert.equal(store.record({...request,[field]:'x'}),false)
  for(const patch of [{brand:'XYZ'},{kind:'other'},{type:'=cmd()'},{shown:'a/b'},{shown:1},{type:'N123AA'}])assert.equal(store.record({...request,...patch}),false)
  assert.ok(store.record({...request,shown:'PC12'}))
  assert.ok(store.record({kind:'paint',type:'E170',shown:'E170',brand:'RPA'}))
  store.close()
  const items=store.list()
  assert.equal(items.length,2)
  assert.equal(items[0].shown,'PC12')
  assert.equal(items[0].selections,2)
  assert.equal(items[1].selections,1)
  assert.match(items[0].first,/^\d{4}-\d{2}-\d{2}$/)
 }finally{store.close();await rm(dir,{recursive:true,force:true})}
})
test('local history accepts only bounded same-origin JSON and rejects unrelated fields',async()=>{
 const store=modelRequests(':memory:')
 const entry=selectionGap(resolveModel(stub('LJ45'),lib))
 const send=async(body,site='same-origin',origin='http://localhost:5183',method='POST',content='application/json')=>{
  const headers={'content-type':content,'sec-fetch-site':site,host:'localhost:5183',origin}
  return store.handle({method,headers,async *[Symbol.asyncIterator](){yield body}},(data,code=200)=>({data,code}))
 }
 try{
  assert.equal((await send('{}','cross-site')).code,403)
  assert.equal((await send('{}','same-origin','http://localhost:9999')).code,403)
  assert.equal((await send('{}','same-origin',undefined,'POST','text/plain')).code,415)
  assert.equal((await send('[')).code,400)
  assert.equal((await send('a'.repeat(257))).code,413)
  assert.equal((await send(JSON.stringify({...entry,reg:'private'}))).code,400)
  assert.equal((await send(JSON.stringify(entry))).code,200)
  assert.equal((await send('',undefined,undefined,'GET')).data.entries.length,1)
 }finally{store.close()}
})
test('Newark last fix stays over 22L when stale, preserves raw GPS height and reports mean sea level separately',()=>{
 assert.equal(last.geo,-75)
 assert.equal(last.gs,119)
 assert.equal(last.runway.airport,'KEWR')
 assert.equal(last.runway.end,'22L')
 assert.ok(Math.abs(displayedAltitude(last)-33.5)<.2)
 assert.deepEqual(localHeights(last).runway,last.runway)
 assert.equal(predictionWindow(last),0)
 const track=new Track(last)
 for(const age of [2,21,35,59]){
  const p=track.sample(last.at+age*1000)
  assert.ok(greatCircle(last,p).km<.00001)
  assert.equal(track.held(last.at+age*1000),age>=3)
 }
 const r={call:last.call,from:{lat:40.69,lon:-74.17},to:{lat:26.07,lon:-80.15}}
 assert.equal(plausibleRoute(last,r),false)
 const next={...last,at:last.at+70e3,gs:150,rate:950,geo:650}
 track.update(next,next.at)
 assert.ok(greatCircle(last,track.sample(next.at+8000)).km>.5)
 assert.equal(track.held(next.at+8000),false)
})
test('landing estimates respect descent, the runway end and terrain, while cruise keeps the full prediction interval',()=>{
 const high={...last,geo:37000,gs:470,runway:undefined}
 assert.equal(predictionWindow(high),35)
 assert.ok(greatCircle(high,project(high,high.at+59e3)).km>8)
 const descent={...last,geo:50,rate:-900}
 assert.ok(predictionWindow(descent)<10)
 const end={...last,geo:250,runway:{...last.runway,remaining:100}}
 assert.ok(greatCircle(end,project(end,end.at+20e3)).km<=.10001)
 const alpine={...last,geo:6210,runway:undefined}
 assert.equal(predictionWindow(alpine,1888),0)
 const track=new Track(alpine)
 track.ground=1888
 track.update({...alpine,at:alpine.at+1000},alpine.at+1000)
 assert.equal(track.ground,undefined)
 assert.ok(!localHeights({...last,track:90}).runway)
})
