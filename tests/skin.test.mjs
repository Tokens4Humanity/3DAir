import {NodeIO} from '@gltf-transform/core'
import assert from 'node:assert/strict'
import test from 'node:test'
import {skinScale,frameBreaks,longBreaks} from '../src/skin.js'

test('A320 surface joints and paired fastener rows clear all 80 glazing surrounds',async()=>{
 const root=(await new NodeIO().read('public/models/a320.glb')).getRoot()
 const primitives=root.listMeshes().flatMap(m=>m.listPrimitives())
 const hull=primitives.find(p=>p.getMaterial()?.getName()==='Airframe zone 012'&&p.getAttribute('POSITION').getCount()>100)
 const pos=hull.getAttribute('POSITION'),uv=hull.getAttribute('TEXCOORD_0')
 const {across,down,x:cx,y:cy}=skinScale
 let samples=0
 for(let i=0;i<pos.getCount();i++){
  const [x,y,z]=pos.getElement(i,[])
  if(Math.abs(x)<1.76||y>3.7||y<2.5||z<-10||z>12)continue
  const [u,v]=uv.getElement(i,[]).map(t=>t*512)
  assert.ok(Math.abs((x<0?u:512-skinScale.starboard-u)-(cx+z*across))<.012,'panel projection x')
  assert.ok(Math.abs((x<0?v:v-87)-(cy-y*down))<.012,'panel projection y')
  samples++
 }
 assert.ok(samples>100)
 const windows=primitives.find(p=>p.getMaterial()?.getName()==='3DA.Window surround').getAttribute('POSITION')
 for(const sign of [-1,1]){
  const stations=[]
  for(let i=0;i<windows.getCount();i++){
   const [x,y,z]=windows.getElement(i,[])
   if(x*sign<=0)continue
   const gapX=Math.min(...frameBreaks.map(b=>Math.abs(cx+z*across-b)/across))
   const gapY=Math.min(...longBreaks.map(b=>Math.abs(cy-y*down-b)/down))
   assert.ok(Math.min(gapX,gapY)>.025,'joint crosses a cabin window at '+z)
   stations.push(z)
  }
  stations.sort((a,b)=>a-b)
  assert.equal(stations.filter((z,i)=>!i||z-stations[i-1]>.05).length,40)
 }
})
