// Read declaration and file metadata only. Never run code from the proposed changes.
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {publicFile} from './public-files.mjs'

const read='I read AGENTS.md before starting.'
const privateFiles='I kept private assets, secrets and personal data out of this pull request.'
const strategy=['This change preserves the current strategy.','This change updates the strategy and records it in AGENTS.md.']
const workflow=['This change involves no 3D development.','I used only GPT 6.3 Astra Persistent for 3D work and only Blender MCP for Blender work.']

export function check(pr,files){
 const errors=[]
 const checked=new Set((pr.body||'').replace(/<!--[\s\S]*?-->/g,'').split(/\r?\n/)
  .filter(line=>/^- \[[xX]\] /.test(line)).map(line=>line.slice(6).trim()))
 if(!checked.has(read))errors.push('Read AGENTS.md and check its acknowledgment in the pull request.')
 if(!checked.has(privateFiles))errors.push('Confirm private assets, secrets and personal data are excluded.')
 if(strategy.filter(s=>checked.has(s)).length!==1)errors.push('Choose exactly one strategy statement.')
 if(workflow.filter(s=>checked.has(s)).length!==1)errors.push('Choose exactly one 3D development statement.')
 if(files.length!==pr.changed_files)errors.push('Could not verify the entire change list. Try again or split the request.')
 const incoming=files.filter(f=>f.status!=='removed')
 if(incoming.some(f=>!publicFile(f.filename)))errors.push('This change includes a path outside the public file list. Review the asset boundary with a maintainer.')
 const handbook=incoming.find(f=>f.filename==='AGENTS.md')
 const policy=incoming.some(f=>/^(\.github\/|tools\/community\/(check-pr|public-files)\.mjs$)/.test(f.filename))
 if(files.some(f=>(f.filename==='AGENTS.md'&&f.status==='removed')||f.previous_filename==='AGENTS.md')){
  errors.push('Keep the contributor handbook at AGENTS.md.')
 }
 if(policy&&!checked.has(strategy[1]))errors.push('Changes to the contribution policy require a documented strategy update.')
 if(checked.has(strategy[1])){
  const lines=handbook?.patch?.split('\n').filter(l=>/^\+[^+]/.test(l))||[]
  if(!lines.some(l=>/^\+\|\s*\d{4}-\d{2}-\d{2}/.test(l))||!lines.some(l=>/^\+[^|#].*\S/.test(l))){
   errors.push('Update the relevant section of AGENTS.md and add a dated decision history row in the same change.')
  }
 }
 return errors
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
 const pr=JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH,'utf8')).pull_request
 const pages=JSON.parse(readFileSync(process.argv[2],'utf8'))
 const errors=check(pr,pages.flat())
 for(const msg of errors)console.error('::error::'+msg)
 if(errors.length)process.exitCode=1
 else console.log('Handbook and public file declarations checked. Review the substance, evidence and asset rights before merging.')
}
