import {engines} from './flight-display.js'

// The last second of actual flight frames, sampled before the user opens
// the information dialog. Never include a long interval from a hidden tab.
export function countFrame(a,now){
 if(a.framesAt==null||now-a.framesAt>2500){
  a.framesAt=now;a.frames=0;a.fps=undefined
  return
 }
 a.frames++
 const span=now-a.framesAt
 if(span>=1000){a.fps=Math.round(a.frames*1000/span);a.framesAt=now;a.frames=0}
}

// Read the existing context only on demand. Some browsers omit the model.
// This identifies what the browser exposes, without inferring any device
// from the operating system or the requested power preference.
export function rendererName(gl){
 try{
  const ext=gl.getExtension('WEBGL_debug_renderer_info')
  if(!ext)return ''
  const raw=gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)||''
  if(/swiftshader|llvmpipe|software rasterizer|microsoft basic render driver/i.test(raw))return 'Software renderer'
  const metal=raw.match(/Metal Renderer:\s*([^,)]+)/)
  return metal?metal[1].trim()+' via Metal':raw
 }catch{return ''}
}

export function flightStats(world,a,now=Date.now(),retryAt=0){
 const {scene,photo,surface}=world
 const rows=[]
 const add=(name,value)=>rows.push([name,value])
 const frame=a.fps?' · '+a.fps+' fps':''
 add('Image',scene.drawingBufferWidth+' × '+scene.drawingBufferHeight+frame)
 if(world.engine)add('Engine',engines.find(([id])=>id===world.engine)?.[1]??world.engine)
 if(world.mode==='photo'&&world.engine==='cesium')add('Ground','Google 3D via Cesium ion')
 if(surface){
  add('Ground','Open terrain and buildings')
  if(surface.buildings)add('Structures',surface.buildings.toLocaleString('en-US')+' parts · '+surface.estimated.toLocaleString('en-US')+' estimated heights')
  add('3D tiles',(surface.pending-surface.processing)+' loading · '+surface.processing+' processing')
 }else if(world.mode==='photo'&&photo?.statistics){
  const s=photo.statistics
  add('3D tiles',s.numberOfPendingRequests+' loading · '+s.numberOfTilesProcessing+' processing')
 }else add('Ground','Terrain and buildings')
 const o=world.overview
 if(o){
  add('Overhead',o.failed?'Unavailable':o.toggle.checked?'3D camera · north up':'Off')
  const last=o.reuse.last
  if(o.toggle.checked&&last)add('Last turn',last.total?last.reused+' of '+last.total+' new tiles first seen overhead':'No new tiles')
 }
 if(a.replay)add('Position','Recorded flight')
 else{
  const seconds=ms=>(Math.max(0,ms)*.001).toFixed(1)+' s'
  const notes=[seconds(now-a.track.current.at)+' old']
  if(Number.isFinite(a.ageAtReceipt))notes.push(seconds(a.ageAtReceipt)+' on arrival')
  add('Position',notes.join(' · '))
  if(retryAt>now)add('Traffic','Rate limited · retry in '+Math.ceil((retryAt-now)/1000)+' s')
  else if(a.feedError)add('Traffic',a.feedError)
  else if(a.lastRequest!=null)add('Traffic',a.lastRequest+' ms response · '+(a.cadence/1000)+' s interval')
  if(a.dailyLimit===6000)add('Feed','adsb.lol · Clearance schedule')
  if(!(retryAt>now)&&Number.isFinite(a.remaining))add('Quota',a.remaining.toLocaleString('en-US')+' requests left')
  if(a.track.course&&a.track.current.noRoll&&!a.track.current.onGround)add('Bank',a.track.current.noTurn?'Estimated from track changes':'Estimated from turn rate')
 }
 return rows
}

export function openInfo(world,a,retryAt){
 const stats=document.getElementById('flightStats')
 stats.open=false
 stats.hidden=!a?.flying||!world.scene
 const list=stats.querySelector('dl')
 list.replaceChildren()
 stats.ontoggle=null
 if(!stats.hidden){
  const rows=flightStats(world,a,Date.now(),retryAt)
  const scene=world.scene
  stats.ontoggle=()=>{
   if(!stats.open||list.childElementCount)return
   const gl2=scene.context?.webgl2??true
   const name=rendererName(scene.canvas.getContext(gl2?'webgl2':'webgl'))
   const gpu=[gl2?'WebGL 2':'WebGL',name].filter(Boolean).join(' · ')
   for(const [label,value] of [['Renderer',gpu],...rows]){
    const dt=document.createElement('dt'),dd=document.createElement('dd')
    dt.textContent=label;dd.textContent=value
    list.append(dt,dd)
   }
  }
 }
 const dialog=document.getElementById('info')
 dialog.showModal();dialog.scrollTop=0
}
