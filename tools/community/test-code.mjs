import {readdirSync} from 'node:fs'
import {spawnSync} from 'node:child_process'

// Quick checks skip the heavier asset tests. The full public suite runs with npm test.
const assetTests = new Set([
  'audio','detail','exterior','landing-gear-assets','landmark-grid','library','lights',
  'night','shore','skin','studio',
].map(name=>name+'.test.mjs'))
const files = readdirSync('tests').filter(f=>f.endsWith('.test.mjs') && !assetTests.has(f))
const result = spawnSync(process.execPath,['--test',...files.sort().map(f=>'tests/'+f)],{stdio:'inherit'})
if(result.error)throw result.error
process.exitCode = result.status ?? 1
