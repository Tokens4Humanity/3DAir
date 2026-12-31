// Export the approved tree into an empty folder, without any Git metadata.
// This tool never creates a remote, a commit, a tag or a publication.
import {execFileSync} from 'node:child_process'
import {chmodSync,copyFileSync,constants,lstatSync,mkdirSync,readdirSync,realpathSync} from 'node:fs'
import {dirname,join,resolve,sep} from 'node:path'
import {fileURLToPath} from 'node:url'
import {publicFile} from './public-files.mjs'
import {webInventory} from './verify-web.mjs'

const root=realpathSync(fileURLToPath(new URL('../..',import.meta.url)))
if(process.argv.length!==3)throw Error('Supply a new empty directory outside this repository')
const target=resolve(process.argv[2])
mkdirSync(target,{recursive:true,mode:0o700})
const out=realpathSync(target)
if(out===root||out.startsWith(root+sep)||readdirSync(out).length)throw Error('Use an empty external directory')
const inventory=webInventory()
const names=execFileSync('git',['ls-files','-z'],{cwd:root,encoding:'utf8',maxBuffer:8*1024*1024})
 .split('\0').filter(publicFile)
const tracked=new Set(names)
for(const path of Object.keys(inventory.files))if(!tracked.has(path))throw Error('Missing tracked web file '+path)
let bytes=0
for(const name of names){
 const src=join(root,name),dest=join(out,name)
 const stat=lstatSync(src)
 if(!stat.isFile()||realpathSync(src)!==src)throw Error('Nonregular input '+name)
 mkdirSync(dirname(dest),{recursive:true})
 copyFileSync(src,dest,constants.COPYFILE_EXCL)
 chmodSync(dest,stat.mode & 0o111 ? 0o755 : 0o644)
 bytes+=stat.size
}
console.log(names.length+' checked paths, '+bytes+' bytes. Review before publishing.')
