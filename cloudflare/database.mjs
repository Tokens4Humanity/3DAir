// Run from the project root. Only SQL for the chosen technical projection
// goes to stdout. Never copy a registry, developer directory or env to dist.
import {readFileSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {requestSchema} from '../server/request-entry.mjs'
import {lookupRegistration} from '../server/registry.mjs'

export const schema=requestSchema+`
CREATE TABLE IF NOT EXISTS airframes(id TEXT PRIMARY KEY, reg TEXT NOT NULL, plane TEXT NOT NULL, extra TEXT) STRICT;
CREATE TABLE IF NOT EXISTS brazil(reg TEXT PRIMARY KEY, detail TEXT NOT NULL, asof TEXT NOT NULL) STRICT;`

const quote=value=>value==null?'NULL':"'"+String(value).replaceAll("'","''")+"'"
export function* projection(kind,db){
 if(kind==='faa'){
  for(const [id,[reg]] of Object.entries(db.fleet)){
   const plane=lookupRegistration(id,reg,'',db)
   if(!plane)continue
   let extra=null
   if(db.delta[id]){
    const {ship,listedEngine,museum,page}=lookupRegistration(id,reg,'DAL1',db)
    extra=JSON.stringify({ship,listedEngine,museum,page})
   }
   yield [id,reg,JSON.stringify(plane),extra]
  }
 }else if(kind==='anac'){
  for(const [reg,[code,manufacturer,model,year]] of Object.entries(db.fleet)){
   if(/^P[PRSTU]-[A-Z]{3}$/.test(reg))yield [reg,JSON.stringify([code,manufacturer,model,year]),db.date]
  }
 }else throw Error('Use schema, faa or anac')
}
export function* statements(kind,db){
 const table=kind==='faa'?'airframes':'brazil'
 const prefix='INSERT OR REPLACE INTO '+table+' VALUES '
 let rows=[],bytes=0
 for(const values of projection(kind,db)){
  const row='('+values.map(quote).join(',')+')'
  const size=Buffer.byteLength(row)+1
  if(size>90000)throw Error('Oversized technical record')
  if(bytes+size>90000||rows.length===200){
   yield prefix+rows.join(',')+';'
   rows=[];bytes=0
  }
  bytes+=size;rows.push(row)
 }
 if(rows.length)yield prefix+rows.join(',')+';'
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const [, ,kind,dir='.local/registry']=process.argv
 if(kind==='schema')console.log(schema)
 else{
  if(kind!=='faa'&&kind!=='anac')throw Error('Use schema, faa or anac')
  const file=join(dir,kind==='faa'?'lookup.json':'br.json')
  for(const sql of statements(kind,JSON.parse(readFileSync(file,'utf8'))))console.log(sql)
 }
}
