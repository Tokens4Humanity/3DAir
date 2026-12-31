import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {files,terms,licenseIndex,filterIndex} from '../src/aircraft-licenses.js'
const read=name=>JSON.parse(readFileSync('public/'+name+'.json'))
const data=files.map(read)
const index=licenseIndex(...data)
const variants=index.flatMap(f=>f.variants)
const byId=id=>variants.find(v=>v.id===id)
const models=dir=>readdirSync('public/'+dir).filter(f=>/\.gl(b|tf)$/.test(f)).map(f=>dir+'/'+f)

test('each selectable exterior, paint option and gear file is listed on License',()=>{
 assert.equal(index.length,121)
 assert.equal(variants.length,1036)
 assert.equal(index.filter(f=>f.editable).length,104)
 assert.equal(new Set(variants.map(v=>v.id)).size,variants.length)
 assert.deepEqual(new Set(variants.map(v=>v.mesh)),new Set([...models('models'),...models('fleet/a')]))
 assert.deepEqual(new Set(variants.map(v=>v.gear).filter(Boolean)),new Set(models('mechanisms/gear')))
 for(const v of variants){
  assert.ok(v.tags.some(t=>t.startsWith('GPL')),v.id)
  assert.ok(v.tags.every(t=>terms[t]),v.id)
  for(const s of v.origins)assert.match(s.url,/^https:\/\/|^\/marks\/credits\.json$/,v.id)
  for(const s of v.origins){
   if(s.url.startsWith('https://github.com/')&&s.url.includes('/tree/')){
    assert.match(s.url,/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/tree\/[a-f0-9]{40}(?:\/(?!.*\/tree\/)[\w/.-]+)?$/,v.id)
   }
  }
  assert.ok(v.origins.every(s=>s.name&&!s.url.includes('undefined')&&!s.url.includes('huggingface.co')),v.id)
 }
 for(const [key,ops] of Object.entries(data[0].paint))for(const op of Object.keys(ops)){
  const v=byId(key+'/'+op)
  assert.ok(v?.origins.some(s=>s.role==='Paint source'),key+'/'+op)
 }
})
test('variant links preserve photos, licenses, and the particular underlying model',()=>{
 for(const [id,rec] of Object.entries(data[3].aircraft)){
  const v=byId(id)
  assert.equal(v.mesh,'fleet/'+data[1].aircraft[id].path)
  for(const photo of rec.photos||[]){
   assert.ok(v.photos.some(p=>p.page===photo.page&&p.author===photo.author&&p.licence===photo.licence),id)
  }
 }
 assert.ok(byId('b738-jal-rb').tags.includes('CC BY 4.0'))
 assert.ok(byId('b77w-air-china').photos.some(p=>p.author.includes('beltz6')))
 assert.deepEqual(byId('a320/DAL').tags,['GPLv2'])
 assert.match(byId('b772').origins[0].url,/Flightradar24/)
 assert.match(byId('b772er').origins[0].url,/fgaddon/)
 assert.match(byId('b764/UAL').origins.at(-1).url,/naviat-dev\/FG-Liveries\/tree\/eae9eaf/)
 assert.match(byId('crj700/AAL').origins.find(o=>o.role==='Paint source').url,/\/Models\/Liveries\/CRJ700$/)
 assert.match(byId('e170/AAL').origins.find(o=>o.role==='Paint source').url,/\/releases\/tag\/index-2026-12-25$/)
 assert.ok(byId('c310').tags.includes('GPLv3'))
 assert.ok(byId('r22').tags.includes('GPLv2+'))
 assert.ok(byId('b712').origins.some(o=>o.role==='Build source'))
})
test('a project mark stays separate from the model and a missing notice stays visible',()=>{
 assert.equal(filterIndex(index,'','brand').length,79)
 const scenes=filterIndex(index,'','editable')
 assert.equal(scenes.length,104)
 assert.ok(scenes.every(f=>f.editable))
 assert.equal(filterIndex(index,'B764','editable').length,0)
 assert.deepEqual(filterIndex(index,'','review').map(f=>f.type).sort(),['AT75','B190','C150','C750','DHC6','S76'])
 assert.equal(filterIndex(index,'delta a320').find(f=>f.type==='A320').variants.some(v=>v.id==='a320/DAL'),true)
 assert.equal(filterIndex(index,'','all','missing').length,0)
 assert.equal(filterIndex(index,'','all','a320/DAL')[0].variants.length,1)
 for(const v of variants)assert.equal(v.tags.includes('3DAir branding'),v.house)
 const fake=structuredClone(data)
 fake[0].aircraft.a320.source='unrecorded'
 assert.throws(()=>licenseIndex(...fake),/Unmapped aircraft/)
})
test('GitHub has one license document and the viewer links to the searchable page',()=>{
 assert.deepEqual(readdirSync('.').filter(path=>/(?:^|[.-])licen[cs]e(?:$|[.-])/i.test(path)),['LICENSE.md'])
 for(const page of ['LICENSE.md','README.md','fleet.html','aircraft-credits.html']){
  assert.ok(readFileSync(page,'utf8').includes('docs/BLENDER-TERMS.md'),page)
 }
 for(const page of ['fleet.html','index.html','evaluation.html']){
  assert.match(readFileSync(page,'utf8'),/license\.html/,page)
 }
 assert.match(readFileSync('src/hangar.js','utf8'),/license\.html\?model=.*variant\.id/)
 assert.doesNotMatch(readFileSync('aircraft-credits.html','utf8'),/<select\b/i)
})
