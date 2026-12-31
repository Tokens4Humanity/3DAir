const kinds=new Set(['model','unknown','load','paint'])
export const requestSchema=`CREATE TABLE IF NOT EXISTS requests (
 kind TEXT NOT NULL, type TEXT NOT NULL, brand TEXT NOT NULL,
 shown TEXT NOT NULL, selections INTEGER NOT NULL,
 first TEXT NOT NULL, last TEXT NOT NULL, PRIMARY KEY(kind,type,brand)
) STRICT;`
const code=/^[A-Z0-9]{1,4}$/
export function validEntry(input){
 if(!input||typeof input!=='object'||Array.isArray(input))return false
 const {kind,type,shown,brand}=input
 if(Object.keys(input).some(k=>!['type','shown','kind','brand'].includes(k)))return false
 return kinds.has(kind)&&typeof type==='string'&&(code.test(type)||type==='UNKNOWN')&&
  typeof shown==='string'&&(shown===''||code.test(shown))&&
  typeof brand==='string'&&(kind==='paint'?/^[A-Z]{3}$/.test(brand):brand==='')
}

export const updateEntry=`INSERT INTO requests VALUES (?, ?, ?, ?, 1, date('now'), date('now'))
   ON CONFLICT(kind,type,brand) DO UPDATE SET
   selections=selections+1, shown=excluded.shown, last=excluded.last`
export const listEntries='SELECT * FROM requests ORDER BY selections DESC, last DESC, type, brand, kind'
