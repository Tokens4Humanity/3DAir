import fs from 'node:fs/promises'
import {basename} from 'node:path'
import {resolveModel} from '../src/model-options.js'
import {reconcileFlight} from '../server/registry.mjs'
const read=async s=>JSON.parse(await fs.readFile(s))
const lib=await read('public/data/catalog.json')
lib.detail=await read('public/data/detail.json')
lib.tails=await read('public/data/tails.json')
const report=process.argv.includes('--report')
const arg=process.argv.slice(2).filter(x=>x!=='--report')
const samples=arg.length?arg:['.local/inspect/ny.json']
const region={alps:'Alps',brasil:'Brazil',dubai:'Dubai',london:'London',sfo:'San Francisco',singapore:'Singapore',sydney:'Sydney',tokyo:'Tokyo',ny:'New York','atl-normalized':'Atlanta'}
const rows=[],gaps=['region,snapshot_utc,reason,icao_type,operator_prefix,reports']
for(const sample of samples){
 const {now,flights}=await read(sample)
 let count=0,paint=0,full=0,hd=0
 const missing={},partial={},substitutions={},blank={},partners={},unidentified={}
 for(const f of flights.map(reconcileFlight)){
  const m=resolveModel(f,lib)
  const key=m.type||'unknown'
  if(m.key)count++
  else missing[key]=(missing[key]||0)+1
  if(m.key&&!m.approx)full++
  if(m.detail)hd++
  if(m.approx){
   const bucket=m.baseType?partial:substitutions
   bucket[key]=(bucket[key]||0)+1
  }
  if(m.paint)paint++
  else if(m.key&&m.op){const k=m.op+'/'+key;blank[k]=(blank[k]||0)+1}
  else if(m.key)unidentified[key]=(unidentified[key]||0)+1
  if(['ENY','RPA','SKW','JIA','EDV','ASH','JZA','QXE','PDT','AWI','GJS','UCA','CPT'].includes(m.op)){
   const k=[m.op,f.type,m.paint||'-'].join('/');partners[k]=(partners[k]||0)+1
  }
 }
 console.log(sample,new Date(now).toISOString(),{total:flights.length,models:count,direct:full,paint,hd})
 for(const [k,v] of Object.entries({missing,partial,blank,partners}))console.log(k,Object.entries(v).sort((a,b)=>b[1]-a[1]).map(([a,b])=>a+':'+b).join(' '))
 if(!report)continue
 const area=region[basename(sample,'.json')]
 if(!area)throw Error('Use one of the recorded regional samples for the report')
 const stamp=new Date(now).toISOString()
 const total=record=>Object.values(record).reduce((n,v)=>n+v,0)
 const values=[flights.length,full,total(partial),total(substitutions),flights.length-count,paint,hd]
 rows.push([area,stamp.slice(0,19).replace('T',' '),...values])
 if(total(missing)!==flights.length-count||total(partial)+total(substitutions)!==count-full||total(blank)+total(unidentified)!==count-paint)throw Error('Inconsistent coverage for '+area)
 const reasons={'no model':missing,'family substitute':partial,'other substitute':substitutions,'no matching paint':blank,'no operator identified':unidentified}
 for(const [reason,items] of Object.entries(reasons)){
  for(const [k,n] of Object.entries(items).sort(([a],[b])=>a.localeCompare(b))){
   const [type,op='']=k.split('/').reverse()
   if(!/^(unknown|[A-Z0-9]{1,6})$/.test(type)||!/^(|[A-Z]{3})$/.test(op))throw Error('Unexpected public code '+k)
   gaps.push([area,stamp,reason,type,op,n].join(','))
  }
 }
}
if(report){
 const sums=rows.reduce((s,r)=>s.map((v,i)=>v+r[i+2]),Array(7).fill(0))
 const table=['| Region | Time (UTC) | Reports | Type | Family | Other substitute | Map only | Paint | Detailed |','| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',...[...rows,['All samples','',...sums]].map(row=>'| '+row.join(' | ')+' |')]
 await fs.mkdir('docs',{recursive:true})
 await fs.writeFile('docs/model-gaps.csv',gaps.join('\n')+'\n')
 await fs.writeFile('docs/COVERAGE.md',[
  '# Aircraft coverage in regional traffic samples',
  'Each row is a point-in-time [adsb.lol](https://www.adsb.lol/docs/open-data/api/) sample under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The server applied registration checks and the browser selection rules to these reports. Areas and times can overlap. A given aircraft may appear more than once.',
  table.join('\n'),
  'Type means an exterior for the resolved ICAO designator, including models built from dimensions. Engines, subvariants and individual aircraft can differ. Family counts existing model-family mappings. Other substitute covers suggested aircraft based on design, engine configuration, dimensions and reported category. Map only means no suitable exterior. These four columns sum to the number of reports.',
  'The [local request catalog](http://127.0.0.1:5183/requests.html) counts selections only. Running this report or hovering over traffic adds nothing to that catalog.',
  'Paint and Detailed overlap with the model counts. Paint counts a selected scheme, including inferred or historic artwork. Detailed counts a match to a detailed fleet export, including neutral finishes. The custom Delta A320 uses a separate mesh and is counted under Type.',
  'The [gap list](model-gaps.csv) groups missing models, substitutions and unresolved paint by region. A substitution can also have a paint gap. A missing operator prefix is common for private flights. A prefix alone does not prove which airline or special scheme is painted on the aircraft. No individual registration or position is included in the list.',
  'See [verification notes](VERIFICATION.md) for the commands and [sources](SOURCES.md) for the underlying data.'
 ].join('\n\n')+'\n')
}
