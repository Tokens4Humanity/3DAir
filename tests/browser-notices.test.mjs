import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'

// Check the files that actually accompany the released web viewer.
// Package manifests and source links alone omit the license texts.
const read=path=>readFileSync(path,'utf8').replace(/\r\n/g,'\n').trim()
const notices=read('public/vendor/licenses.txt')
test('browser distribution retains the installed renderer and decoder notices',()=>{
 const required=[
  '3d-tiles-renderer/LICENSE','three/LICENSE','meshoptimizer/LICENSE.md',
  'egm96-universal/LICENSE.md','fflate/LICENSE','@mapbox/point-geometry/LICENSE',
  '@mapbox/vector-tile/LICENSE.txt','pbf/LICENSE','lucide/LICENSE','leaflet/LICENSE'
 ]
 const normalize=s=>s.replace(/\s+/g,' ')
 const full=normalize(notices)
 for(const name of required){
  assert.ok(full.includes(normalize(read('node_modules/'+name))),'Missing upstream notice for '+name)
 }
 assert.match(notices,/Draco[^\n]+Apache License 2.0/)
 assert.match(read('public/vendor/LICENSE'),/Apache License\s+Version 2\.0/)
})

// PMTiles omits its repository license from the npm archive.
// Three.js embeds Earcut as source. Check the reviewed upstream text
// without fetching anything in a clean checkout.
test('the map archive and polygon library retain their upstream terms',()=>{
 for(const [name,sha] of [
  ['PMTiles','0371c38f338835f7fc13ed71176f3d92144e22c8b736a31cced57adbbeb647b3'],
  ['Earcut','efde38c4dce02982d5675a59eeebc3045d611b215ad5f7d50b30e3bcda9d227f']
 ]){
  const start=notices.indexOf('----- '+name+' -----')
  assert.ok(start>=0,'Missing '+name+' notice')
  const text=notices.slice(notices.indexOf('\n',start)+1).split('\n----- ')[0].trim()
  assert.equal(createHash('sha256').update(text).digest('hex'),sha)
 }
})
