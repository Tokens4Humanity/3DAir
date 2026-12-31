import {test} from 'node:test'
import assert from 'node:assert/strict'
import {prepareRoofs} from '../src/earth/roof.js'

test('roof imagery reuses only the visible children and scales the right quadrant',()=>{
 const root={x:12,y:4,z:14}
 const leaf={x:25,y:8,z:15,parent:root}
 const crop={x:0,y:0,z:1}
 const row={x:51,y:17,z:16,parent:leaf}
 const other={x:14,y:4,z:14}
 const info=new Map([root,leaf,row,other].map((t,i)=>[t,{map:{id:i,image:{width:256}},crop}]))
 const roof={base:root}
 const choices=prepareRoofs(new Set([root,leaf,row,other,roof]),t=>info.get(t))
 assert.equal(choices.size,1)
 const {pieces,size}=choices.get(roof)
 assert.equal(size,1024)
 assert.deepEqual(pieces.map(p=>p.map.id),[0,1,2])
 assert.deepEqual(pieces.map(p=>p.rect),[[0,0,1],[.5,0,.5],[.75,.25,.25]])
})
test('a single layer does not allocate a second copy of the photograph',()=>{
 const root={x:12,y:4,z:14}
 const choices=prepareRoofs(new Set([root,{base:root}]),()=>({map:{image:{width:256}}}))
 assert.equal(choices.size,0)
})
