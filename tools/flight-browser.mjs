import {chromium} from 'playwright'
import assert from 'node:assert/strict'

// Point alternate worktrees at their own loopback address. Smoke tests
// with simulated traffic must never target a public deployment.
const origin=new URL(process.env.APP_URL||process.env.AIR_ORIGIN||
 (process.env.QA_HOST==='localhost'?'http://localhost:5183':'http://127.0.0.1:5183'))
assert.ok(['localhost','127.0.0.1','[::1]'].includes(origin.hostname)&&origin.protocol==='http:')
export const local=origin.origin+'/'
export const qaFolder=process.env.QA_OUT||'.local/qa'
export function flightBrowser(ipv6=origin.hostname==='localhost',args=[]){
 return chromium.launch({
  headless:true,
  ...(process.env.BROWSER?{executablePath:process.env.BROWSER}:{channel:'chrome'}),
  args:['--enable-gpu','--mute-audio',...args,
   ...(process.platform==='darwin'?['--use-angle=metal']:[]),
   ...(ipv6?['--host-resolver-rules=MAP localhost [::1]']:[])]
 })
}

// Count only scenery traffic. Retain no URL, request header or tile ID.
const hosts=new Set(['tiles.mapterhorn.com','basemap.nationalmap.gov','maps.nj.gov','raster.geosampa.prefeitura.sp.gov.br','pgeo3.rio.rj.gov.br',
 'overturemaps-extras-us-west-2.s3.us-west-2.amazonaws.com','tile.googleapis.com'])
export function sceneryRequest(request){
 const u=new URL(request.url())
 return hosts.has(u.hostname)||u.pathname==='/api/canopy'
}
