// An optional source archive has no .git directory. Don't report the parent
// project's commit as the upstream revision for a paint or aircraft.
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {existsSync, readFileSync} from 'node:fs'
import {basename} from 'node:path'

const read = file => JSON.parse(readFileSync(file))
export function inputRevision(dir) {
  if (existsSync(dir+'/.git')) {
    return execFileSync('git',['-C',dir,'rev-parse','HEAD'],{encoding:'utf8'}).trim()
  }
  const key = basename(dir)
  const expected = read('assets/aircraft-sources.json').git[key]?.commit
  if (expected && dir === '.local/'+key) {
    for (const [group,pack] of Object.entries(read('assets/inputs.lock.json').packs)) {
      const file = '.local/inputs/'+group+'.json'
      if (!existsSync(file)) continue
      const data = readFileSync(file)
      if (createHash('sha256').update(data).digest('hex') !== pack.receipt) throw Error('Invalid receipt '+file)
      const receipt = JSON.parse(data)
      if (receipt.revisions[key] !== expected) continue
      for (const [name,sha] of Object.entries(receipt.files)) {
        if (name.startsWith(dir+'/') && createHash('sha256').update(readFileSync(name)).digest('hex') !== sha) {
          throw Error('Changed upstream input '+name)
        }
      }
      return expected
    }
  }
  throw Error('Missing verified source for '+dir+'. See docs/BUILD.md.')
}
