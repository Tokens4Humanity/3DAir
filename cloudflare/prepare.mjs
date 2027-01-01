// Run after a clean Vite build. Nothing leaves the checkout without --upload.
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {lstatSync,readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {webInventory} from '../tools/community/verify-web.mjs'

const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const headers=`/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: microphone=(), camera=(), geolocation=()
/assets/*
  Cache-Control: public, max-age=31536000, immutable
/fleet/a/*
  Cache-Control: public, max-age=31536000, immutable
  Content-Type: model/gltf+json
/fleet/t/*
  Cache-Control: public, max-age=31536000, immutable
/fleet/g/*
  Cache-Control: public, max-age=31536000, immutable
/cesium/*
  Cache-Control: public, max-age=86400
`
const ignore='models/*.glb\nmechanisms/gear/*.glb\n'
const check=(condition,message)=>{if(!condition)throw Error(message)}
export function glbRelease(meta){
 const files=Object.entries(meta.files).filter(([p])=>/^public\/(models|mechanisms\/gear)\/[\w-]+\.glb$/.test(p)).sort()
 check(files.length===meta.counts.base+meta.counts.gear,'Unexpected GLB set')
 return {files,release:'glb-'+sha(JSON.stringify(files)).slice(0,20)}
}
const pages=['index.html','fleet.html','requests.html','evaluation.html','license.html']
function verifyDist(meta){
 check(lstatSync('dist').isDirectory(),'Build dist before preparing a release')
 const expected=new Map(Object.entries(meta.files).filter(([p])=>p.startsWith('public/')).map(([p,v])=>[p.slice(7),v]))
 for(const path of pages)expected.set(path,null)
 function visit(prefix){
  for(const entry of readdirSync('dist/'+prefix,{withFileTypes:true})){
   const path=prefix+entry.name
   if(entry.isDirectory()){visit(path+'/');continue}
   check(entry.isFile(),'Unexpected link '+path)
   if(['.assetsignore','_headers'].includes(path))continue
   const data=readFileSync('dist/'+path)
   if(expected.has(path)){
    const row=expected.get(path)
    if(row)check(row[0]===data.length&&row[1]===sha(data),'Web export changed '+path)
    else check(data.includes('<html'),'Invalid page '+path)
    expected.delete(path)
   }else if(/^cesium\/(Cesium\.js|(Assets|ThirdParty|Workers|Widgets)\/.+)$/.test(path)){
    check(data.equals(readFileSync('node_modules/cesium/Build/Cesium/'+path.slice(7))),'Unexpected Cesium content '+path)
   // The two lazy engines share Vite's three.core chunk. Keep other
   // dotted basenames, source maps and unhashed files outside the bundle.
   }else check(/^assets\/(?:[\w-]+-[\w-]{8}\.(css|js)|three\.core-[\w-]{8}\.js)$/.test(path),'Unexpected build file '+path)
  }
 }
 visit('')
 check(!expected.size,'Missing build file '+expected.keys().next().value)
}
function upload(bucket,release,files){
 const wrangler=process.env.WRANGLER||'wrangler'
 const profile=process.env.WRANGLER_PROFILE
 const options=['--remote','--config','cloudflare/wrangler.jsonc','--env','production',...(profile?['--profile',profile]:[])]
 const run=(...args)=>execFileSync(wrangler,['r2','object',...args,...options],{
  maxBuffer:52*1024*1024,env:{...process.env,CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV:'false'}
 })
 for(const [source,[,digest]] of files){
  const name=source.slice(7),key=bucket+'/'+release+'/'+name
  run('put',key,'--file','dist/'+name,'--content-type','model/gltf-binary')
  check(sha(run('get',key,'--pipe'))===digest,'R2 verification failed for '+name)
  console.log('Verified',name)
 }
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 process.chdir(fileURLToPath(new URL('../',import.meta.url)))
 const config=JSON.parse(readFileSync('cloudflare/wrangler.jsonc','utf8')).env.production
 const meta=webInventory()
 verifyDist(meta)
 const {files,release}=glbRelease(meta)
 check(config.vars.AIRCRAFT_RELEASE===release,'Set AIRCRAFT_RELEASE to '+release+' and upload before deployment')
 writeFileSync('dist/.assetsignore',ignore)
 writeFileSync('dist/_headers',headers)
 const bucket=config.r2_buckets.find(b=>b.binding==='AIRCRAFT').bucket_name
 console.log('R2',bucket,release,files.length,'GLBs')
 if(process.argv.includes('--upload'))upload(bucket,release,files)
}
