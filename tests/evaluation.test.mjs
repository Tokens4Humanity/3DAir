import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {groups} from '../src/evaluation-routes.js'
import {readView} from '../src/view.js'
import {hangarIndex,fromParams,suggestedExterior} from '../src/hangar-index.js'
import {guide} from '../tools/community/evaluation.mjs'

const read=p=>readFileSync(p,'utf8')
const data=name=>JSON.parse(read('public/data/'+name+'.json'))
const doc=read('docs/EVALUATION.md')
const links=groups.flatMap(g=>g.rows.flatMap(r=>r.slice(2).map(l=>l[1])))
test('test directory matches public guide and only links to app pages',()=>{
 assert.equal(guide(doc),doc,'Run npm run docs:evaluation')
 assert.equal(new Set(links).size,links.length)
 for(const path of links){
  const u=new URL(path,'http://localhost')
  assert.equal(u.origin,'http://localhost')
  assert.ok(['/','/fleet.html','/requests.html'].includes(u.pathname))
  assert.ok(doc.includes('http://127.0.0.1:5183'+path+')'))
  assert.ok(!u.username&&!u.password&&!u.hash)
  for(const name of u.searchParams.keys())assert.ok(!/key|token|secret|auth/i.test(name))
 }
})
test('every saved flight has a reachable link and each time is within the recorded track',()=>{
 const saved=[...read('src/main.js').matchAll(/^ ([A-Z0-9]+):\{name:'.+?',place:/gm)].map(m=>m[1]).sort()
 assert.ok(saved.length>=8)
 const seen=new Set()
 for(const path of links){
  const q=new URL(path,'http://localhost').searchParams
  if(!q.has('replay'))continue
  const name=q.get('replay')
  const rows=data(name.toLowerCase()).points
  const duration=(rows.at(-1).at-rows[0].at)/1000
  assert.ok(q.has('t')&&+q.get('t')>=0&&+q.get('t')<=duration,path)
  assert.ok(doc.includes('| '+name+' | '+duration+' |'),name)
  assert.equal(rows[0].call,name)
  if(q.has('tiles')){
   assert.ok(['globe','1'].includes(q.get('tiles')))
   const parsed=readView(q)
   assert.equal(parsed.scenery,'terrain')
   assert.equal(parsed.paused,true)
   assert.equal(parsed.globeScale,q.get('globeRadius')==='2'?2:1)
  }
  seen.add(name)
 }
 assert.deepEqual([...seen].sort(),saved)
})
test('the README image leads to the same New York view in the guide and the app',()=>{
 const replay=groups.find(g=>g.id==='replay')
 const matches=replay.rows.flatMap(row=>row.slice(2)).filter(([label])=>label==='README view')
 assert.equal(matches.length,1)
 const path=matches[0][1]
 assert.equal(new URL(path,'http://localhost').searchParams.get('replay'),'RPA5753')
 assert.ok(read('docs/FLYING.md').includes('http://127.0.0.1:5183'+path+')'))
 assert.ok(read('docs/FLYING.md').includes('https://3dair.org'+path+')'))
 assert.ok(read('README.md').includes('(docs/delta-new-york.jpg)](https://3dair.org'+path+')'))
})
test('globe comparisons vary only the radius',()=>{
 for(const g of groups.filter(g=>['globe','turn'].includes(g.id))){
  for(const [,,one,two] of g.rows)assert.equal(two[1],one[1]+'&globeRadius=2')
 }
})
test('lab examples resolve to the requested livery or the stated substitute',()=>{
 const lib={...data('catalog'),detail:data('detail'),tails:data('tails')}
 const frames=hangarIndex(lib,lib.detail,data('kit-names'))
 for(const path of links.filter(p=>p.startsWith('/fleet.html?'))){
  const q=new URL(path,'http://localhost').searchParams
  if(q.get('type')==='B350'){
   assert.equal(suggestedExterior(frames,lib,'B350')?.frame.type,'BE20')
  }else{
   assert.equal(fromParams(frames,q).variant.id,q.get('model'),path)
  }
 }
})

test('only the optional photography comparison requests the direct provider',()=>{
 const scenes=groups.find(g=>g.id==='layers').rows.find(row=>row[0]==='Manhattan ground')
 const pairs=scenes.slice(2).map(([name,path])=>[name,readView(new URL(path,'http://localhost').searchParams)])
 const modes=new Map(pairs)
 assert.equal(modes.get('Google 3D')?.scenery,'photo')
 assert.equal(modes.get('Terrain')?.scenery,'terrain')
 assert.deepEqual({...modes.get('Google 3D'),scenery:'terrain'},modes.get('Terrain'))
 assert.equal(links.filter(path=>new URL(path,'http://localhost').searchParams.get('terrain')==='photo').length,1)
})
