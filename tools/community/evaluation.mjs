import {readFileSync,writeFileSync} from 'node:fs'
import {groups} from '../../src/evaluation-routes.js'
import {pathToFileURL} from 'node:url'

export function guide(input) {
 const begin='<!-- flight tests -->',end='<!-- end flight tests -->'
 if(!input.includes(begin)||!input.includes(end))throw Error('Missing guide markers')
 const rows = groups.map(({title,note,rows})=>{
  const table=rows.map(([name,what,...links])=>{
   const cell=links.map(([label,route])=>'['+label+'](http://127.0.0.1:5183'+route+')').join(' · ')
   return '| '+name+' | '+cell+' | '+what+' |'
  })
  return ['### '+title,'',note,'','| Scene | Open locally | What to check |','| --- | --- | --- |',...table].join('\n')
 })
 return input.slice(0,input.indexOf(begin)+begin.length)+'\n\n'+rows.join('\n\n')+'\n\n'+input.slice(input.indexOf(end))
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
 const path=new URL('../../docs/EVALUATION.md',import.meta.url)
 writeFileSync(path,guide(readFileSync(path,'utf8')))
}
