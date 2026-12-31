import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
const read=async n=>JSON.parse(await fs.readFile('public/data/'+n+'.json'))

test('each 5° file is whole and elevations use the same height convention',async()=>{
 const index=await read('landmarks/index')
 const count={a:0,t:0,m:0}
 let unresolved=0
 for(const [key,n] of Object.entries(index.cells)){
  const rows=await read('landmarks/'+key)
  assert.equal(rows.length,n)
  for(const [kind,lat,lon,h,name,rank,z] of rows){
   assert.ok(kind in count&&name.length>0&&Number.isFinite(rank))
   assert.ok(Math.abs(lat)<=90&&Math.abs(lon)<=180)
   if(h==null){assert.equal(z,null);unresolved++}
   else assert.ok(Number.isFinite(z)&&Math.abs(h-z)<115)
   count[kind]++
  }
 }
 assert.deepEqual(count,{a:4010,t:17097,m:477044})
 assert.equal(unresolved,759)
})
