// Read the actual gallery and glTF references rather than guessing by filename.
import {readFileSync} from 'node:fs'
import {posix} from 'node:path'
import {hangarIndex} from '../../src/hangar-index.js'

const read = path => JSON.parse(readFileSync(path, 'utf8'))
const gallery = hangarIndex(...['catalog','detail','kit-names'].map(k => read('public/data/'+k+'.json')))
const files = new Set(read(0))
const dependencies = {}
for (const frame of gallery) {
  const keys = new Set(frame.variants.map(v => v.key))
  const selected = new Set()
  const take = path => {
    if (!files.has(path)) throw Error('Missing dependency for '+frame.type+' — '+path)
    selected.add(path)
  }
  for (const v of frame.variants) {
    if (!v.detail) {
      take('public/models/'+v.key+'.glb')
      continue
    }
    const path = 'public/fleet/'+v.detail.path
    if (selected.has(path)) continue
    take(path)
    const gltf = read(path)
    for (const {uri} of [...gltf.buffers, ...gltf.images||[]]) {
      if (!uri || uri.startsWith('data:')) continue
      const dep = posix.join(posix.dirname(path), uri)
      if (!/^public\/fleet\/[gt]\/[a-z0-9]+\.(png|bin|webp)$/.test(dep)) throw Error('Unexpected glTF resource '+dep)
      take(dep)
      const doors = 'public/mechanisms/'+posix.parse(dep).name+'.json'
      if (files.has(doors)) take(doors)
    }
  }
  const sources = new Set([frame.type.toLowerCase(),...keys])
  if (frame.type==='BCS1'||frame.type==='BCS3') sources.add('pw1500g')
  if (frame.type==='B744') sources.add('b744-components')
  if (frame.type==='E75L') sources.add('e175')
  for (const path of files) {
    const [,root,part] = path.split('/')
    if (path.startsWith('editable/detailed/') && sources.has(part)) take(path)
    if (path.startsWith('editable/base/') && sources.has(part.split('-')[0].toLowerCase())) take(path)
    if (root==='paint' && keys.has(part)) take(path)
    if (path.startsWith('public/mechanisms/gear/') && keys.has(posix.parse(path).name)) take(path)
    if (path.startsWith('assets/profiles/') && keys.has(posix.parse(path).name)) take(path)
  }
  if (![...selected].some(p=>/\.gl(b|tf)$/.test(p))) throw Error('No exterior for '+frame.type)
  dependencies[frame.type] = [...selected].sort()
}
const all = new Set(Object.values(dependencies).flat())
const missed = [...files].filter(p=>/^(public\/(models|paint|mechanisms|fleet)\/|editable\/(base|detailed)\/|assets\/profiles\/)/.test(p)
  && !p.endsWith('credits.json') && !p.endsWith('.txt') && !all.has(p))
if(missed.length) throw Error('Unassigned assets require review: '+missed.length+' '+missed.slice(0,10).join(' '))
console.log(JSON.stringify({aircraft:dependencies,variants:gallery.reduce((n,f)=>n+f.variants.length,0)}))
