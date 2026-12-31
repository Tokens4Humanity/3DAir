import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {houseId,houseLayout,stations} from '../src/house-layout.js'
import {hangarIndex,lookup,fromParams} from '../src/hangar-index.js'
import {resolveModel,selectionGap,loadExterior} from '../src/model-options.js'
import {studioURL} from '../src/library-link.js'

const data=name=>JSON.parse(readFileSync('public/data/'+name+'.json'))
const lib={...data('catalog'),detail:data('detail'),tails:data('tails')}
const frames=hangarIndex(lib,lib.detail,data('kit-names'))
const report=(type,call='XYZ170')=>({type,id:'001238',call,reg:'N828MD',gs:195})
const view=(id,painted=true)=>new URL(studioURL(id,'N828MD',{house:{},painted},lib.detail),'http://localhost').searchParams

test('each 3DAir layout points to a selectable exterior without a donor airline',()=>{
 const layouts=new Set()
 for(const frame of frames){
  for(const v of frame.variants.filter(v=>v.house)){
   const a=houseLayout(v)
   assert.ok(a?.length===9&&a.every(Number.isFinite),v.id)
   const [nose,length,,,rx,ry,z,,size]=a
   assert.ok(nose<0&&length>0&&rx>0&&ry>0&&z>0&&size>0,v.id)
   assert.equal(houseId(v),v.id)
   assert.equal(v.paint,null)
   assert.equal(v.op,undefined)
   layouts.add(a)
  }
  const id=resolveModel(report(frame.type),lib)
  if(!houseLayout(id))continue
  const {frame:f,variant:v,base}=fromParams(frames,view(id))
  assert.equal(frame,f)
  assert.equal(v.id,houseId(id))
  assert.equal(v.detail?.path,id.detail?.path)
  assert.equal(base,false)
  assert.equal(fromParams(frames,view(id,false)).base,true)
  assert.equal(lookup(frames,frame.type+' 3DAir livery')[0]?.match.id,v.id)
 }
 assert.equal(layouts.size,Object.keys(stations).length)
})
test('E175 fallback keeps the operator gap and library registration while known paint still wins',()=>{
 const f={...report('E75L','RPA3400'),reg:'N761YX',id:'AA477B'}
 const id=resolveModel(f,lib)
 assert.equal(id.paint,null)
 assert.equal(id.airline,'Republic Airways')
 assert.ok(houseLayout(id))
 assert.deepEqual(selectionGap(id),{kind:'paint',type:'E75L',brand:'RPA',shown:'E75L'})
 const link=new URL(studioURL(id,f.reg,{house:{},painted:true},lib.detail),'http://localhost')
 assert.equal(link.searchParams.get('model'),'hd-e75l-3dair')
 assert.equal(link.searchParams.get('reg'),f.reg)
 const matched=resolveModel({...report('B764','UAL885'),id:'AA44D0',reg:'N76065'},lib)
 assert.equal(matched.paint,'UAL')
 assert.equal(selectionGap(matched),null)
 const known=new URL(studioURL(matched,'N76065',{painted:true},lib.detail),'http://localhost')
 assert.equal(known.searchParams.get('model'),'b764/UAL')
})
test('substitutes never inherit a registration, and detailed stock finishes remain available',()=>{
 const id=resolveModel(report('B733'),lib)
 assert.ok(id.approx)
 const q=view(id)
 assert.equal(q.get('for'),'B733')
 assert.equal(q.get('reg'),'')
 assert.equal(fromParams(frames,q).variant.id,'hd-b737-3dair')
 assert.equal(selectionGap(id).kind,'model')
 for(const code of ['C172','EC35','A3ST'])assert.equal(houseLayout(resolveModel(report(code),lib)),undefined)
})
test('lost operator artwork counts as a missing paint even when an illustrated finish loads',async()=>{
 const f={...report('B764','UAL885'),id:'AA44D0',reg:'N76065'}
 const id=resolveModel(f,lib)
 const result=await loadExterior({load:async()=>true,hasPaint:true,house:{}},f,id,lib,()=>true)
 assert.ok(result.paintMissing)
 assert.equal(result.verified,false)
 assert.equal(result.paint,null)
 assert.deepEqual(selectionGap(result),{kind:'paint',type:'B764',brand:'UAL',shown:'B764'})
 assert.equal(view(result).get('model'),'b764-3dair')
})
