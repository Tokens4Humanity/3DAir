import {mkdirSync} from 'node:fs'
import {dirname} from 'node:path'
import {DatabaseSync} from 'node:sqlite'

const kinds=new Set(['model','unknown','load','paint'])
const code=/^[A-Z0-9]{1,4}$/
function valid(input){
 if(!input||typeof input!=='object'||Array.isArray(input))return false
 const {kind,type,shown,brand}=input
 if(Object.keys(input).some(k=>!['type','shown','kind','brand'].includes(k)))return false
 return kinds.has(kind)&&typeof type==='string'&&(code.test(type)||type==='UNKNOWN')&&
  typeof shown==='string'&&(shown===''||code.test(shown))&&
  typeof brand==='string'&&(kind==='paint'?/^[A-Z]{3}$/.test(brand):brand==='')
}

// Aggregate in place, shared by local browser sessions. Never accept or log
// flight identifiers, registrations, positions, individual events or users.
export function modelRequests(file='.local/model-requests.sqlite'){
 let db
 function open(){
  if(db)return db
  if(file!==':memory:')mkdirSync(dirname(file),{recursive:true})
  const next=new DatabaseSync(file)
  try{
   next.exec(`PRAGMA busy_timeout=1000;
    CREATE TABLE IF NOT EXISTS requests (
     kind TEXT NOT NULL, type TEXT NOT NULL, brand TEXT NOT NULL,
     shown TEXT NOT NULL, selections INTEGER NOT NULL,
     first TEXT NOT NULL, last TEXT NOT NULL, PRIMARY KEY(kind,type,brand)
    ) STRICT;`)
   db=next
   return db
  }catch(e){next.close();throw e}
 }
 function record(entry){
  if(!valid(entry))return false
  const {kind,type,shown,brand}=entry
  open().prepare(`INSERT INTO requests VALUES (?, ?, ?, ?, 1, date('now'), date('now'))
   ON CONFLICT(kind,type,brand) DO UPDATE SET
   selections=selections+1, shown=excluded.shown, last=excluded.last`).run(kind,type,brand,shown)
  return true
 }
 const list=()=>open().prepare('SELECT * FROM requests ORDER BY selections DESC, last DESC, type, brand, kind').all()
 const close=()=>{db?.close();db=null}
 async function handle(req,send){
  try{
   if(req.method==='GET')return send({entries:list()})
   if(req.method!=='POST'||!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))return send({error:'Expected JSON'},415)
   if(req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin')return send({error:'Local browser only'},403)
   if(req.headers.origin&&new URL(req.headers.origin).host!==req.headers.host)return send({error:'Local browser only'},403)
   let body=''
   for await (const chunk of req){
    if(body.length+chunk.length>256)return send({error:'Too large'},413)
    body+=chunk
   }
   if(!record(JSON.parse(body)))return send({error:'Invalid model request'},400)
   return send({ok:true})
  }catch(e){
   if(e instanceof SyntaxError)return send({error:'Invalid request'},400)
   return send({error:'Model history unavailable'},503)
  }
 }
 return {handle,record,list,close}
}
