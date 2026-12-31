import {resolve4} from 'node:dns'
import {get} from 'node:https'

// Public, asset-read only. The Worker can rotate the dedicated contributor
// token without changing a clone. Never forward cookies or local credentials.
const localHosts=new Set(['127.0.0.1:5183','localhost:5183'])
const endpoint='https://3dair.org/api/cesium-preview'
async function preview(){
 const signal=AbortSignal.timeout(3000)
 try{
  return await fetch(endpoint,{credentials:'omit',redirect:'error',signal})
 }catch(error){
  if(error.cause?.code!=='ENOTFOUND')throw error
  // The host cache can retain a negative response after a DNS change.
  // Retry once against the machine's configured resolver, within the same
  // deadline. Keep the hostname for TLS and never follow a redirect.
  return new Promise((resolve,reject)=>{
   const lookup=(host,options,done)=>resolve4(host,(err,ips)=>done(err,ips?.[0],4))
   get(endpoint,{family:4,lookup,signal},res=>{
    if(res.statusCode!==200){res.resume();reject(Error('Preview unavailable'));return}
    resolve(new Response(res))
   }).on('error',reject)
  })
 }
}
export function localScenery(env){
 let pending,token='',until=0
 return async function browserToken(host){
  const supplied=env.CESIUM_ION_TOKEN?.trim()
  if(supplied)return supplied===env.ADSB_LOL_KEY?.trim()?'':supplied
  if(!localHosts.has(host)||env.CESIUM_PREVIEW==='off')return ''
  if(Date.now()<until)return token
  if(!pending){
   pending=(async()=>{
    try{
     const response=await preview()
     if(!response.ok)throw Error('Preview unavailable')
     const data=await response.json()
     if(typeof data.ion!=='string'||!/^eyJ[\w-]+\.[\w-]+\.[\w-]+$/.test(data.ion)||data.ion.length>2048||data.ion===env.ADSB_LOL_KEY?.trim())throw Error('Invalid preview')
     token=data.ion
     until=Date.now()+300000
    }catch{
     token=''
     until=Date.now()+15000
    }
    return token
   })().finally(()=>{pending=undefined})
  }
  return pending
 }
}
