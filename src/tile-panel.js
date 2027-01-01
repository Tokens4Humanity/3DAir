import {TileActivity,TileTraffic} from './tile-activity.js'
import {diff} from './motion.js'
import {encodeView} from './view.js'
import {MiB} from './scenery-memory.js'

const $=id=>document.getElementById(id)
const number=n=>n.toLocaleString('en-US')
const fraction=(n,total)=>total?number(n)+' / '+number(total):'—'
const ratio=(n,total)=>total?fraction(n,total)+' · '+Math.round(n/total*100)+'%':'—'
const range=m=>m>=1000?(m/1000).toFixed(1)+' km':number(Math.round(m))+' m'
const set=(el,text)=>{if(el.textContent!==text)el.textContent=text}

export class TilePanel{
 constructor(world,getFlight,onURL,closeMenus){
  this.w=world
  this.getFlight=getFlight
  this.url=onURL
  this.root=$('tileActivity')
  this.list=this.root.querySelector('dl')
  this.checkbox=$('showActivity')
  this.test=$('tileTest')
  this.help=$('tileHelp')
  this.checkbox.onchange=()=>{
   closeMenus()
   this.setOpen(this.checkbox.checked)
   $('orbit').focus({preventScroll:true})
  }
  $('closeActivity').onclick=()=>this.checkbox.click()
  $('activityInfo').onclick=()=>{
   this.help.hidden=!this.help.hidden
   $('activityInfo').setAttribute('aria-expanded',String(!this.help.hidden))
  }
  $('revealFlight').onclick=()=>this.reveal()
  $('globeTest').onclick=()=>this.link()
  $('globeTest').onpointerdown=()=>this.link()
  this.test.onclick=()=>{
   const a=world.activity
   if(a?.hold){this.resume();return}
   if(!a?.main.size)return
   if(a.phase==='away'){
    a.back()
    Object.assign(world.target,this.startView)
   }else{
    this.startView={...world.cam}
    a.turn()
    // Just below 180 to keep the direction deterministic at the wrap.
    world.target.a=world.cam.a+179.99
   }
   this.traffic.reset()
   this.next=0
   this.refresh(performance.now())
  }
 }
 destroy(){
  if(this.w.activity)this.setOpen(false)
  this.checkbox.onchange=null
  for(const id of ['closeActivity','activityInfo','revealFlight','globeTest','tileTest'])$(id).onclick=null
  $('globeTest').onpointerdown=null
 }
 resume(){
  const a=this.w.activity
  if(!a?.hold)return
  a.resume()
  this.next=0
  this.refresh(performance.now())
 }
 link(){
  const flight=this.getFlight()
  if(!flight?.flying)return
  const p=encodeView(flight,this.w)
  if(flight.replay)p.set('pause','1')
  p.set('tiles','globe')
  $('globeTest').href='?'+p
 }
 setOpen(open,globe=false){
  const w=this.w
  if(!open&&w.globeOnly)w.revealGround()
  this.traffic?.dispose()
  this.traffic=open?new TileTraffic(w.mode==='photo'?null:()=>w.service?.received??0):null
  w.activity=open?new TileActivity(globe):null
  const o=w.overview
  if(open&&!globe&&o?.active&&!w.surface&&w.mode==='photo'){
   for(const tile of o.visible.slice(0,o.selected)){
    if(!tile.isDestroyed()&&tile.contentAvailable)w.activity.visible(tile,true,o.stats.draws)
   }
  }else if(open&&!globe&&o?.active&&w.surface){
   for(const tile of o.visible)w.activity.visible(tile,true,o.stats.draws)
  }
  this.checkbox.checked=open
  this.settledAt=null
  this.root.hidden=!open||globe
  $('globeTrial').hidden=!globe
  $('viewer').classList.toggle('globeTrial',globe)
  this.help.hidden=true
  $('activityInfo').setAttribute('aria-expanded','false')
  this.next=0
  if(!globe&&open)this.link()
  if(this.getFlight()?.flying)this.url()
 }
 reveal(){
  const w=this.w
  if(!w.globeOnly)return
  if(!w.surface&&!w.gate||w.activity.mainBefore||!w.overview||w.overview.failed){
   this.setOpen(false)
   w.notice('Globe test unavailable. Showing the regular flight view.')
   return
  }
  this.radius=w.overview.radius
  w.activity.reveal(w.surface?w.overview.view:w.overview.camera,this.radius,!!this.getFlight()?.paused)
  this.globeBytes=this.traffic.label
  this.traffic.reset()
  w.revealGround()
  $('viewer').classList.remove('globeTrial')
  $('globeTrial').hidden=true
  this.root.hidden=false
  w.overview.resize()
  this.next=0
  this.link()
  this.url()
  $('orbit').focus({preventScroll:true})
 }
 refresh(now){
  const w=this.w,a=w.activity
  if(!a||now<this.next)return
  this.next=now+180
  if(!w.surface&&(!w.photo||w.mode!=='photo')){
   this.setOpen(false)
   return
  }
  const metrics=w.photo?.statistics
  const loading=w.surface?.pending??(metrics.numberOfPendingRequests+metrics.numberOfTilesProcessing)
  const r=a.read(),phase=r.phase
  if(phase==='globe'){
   if(!w.overview||w.overview.failed||!w.surface&&!w.gate||a.mainBefore){this.reveal();return}
   set($('globeCount'),r.globe?number(r.globe)+' globe tile'+(r.globe===1?'':'s'):'Preparing the globe…')
   if(loading||!r.globe||w.overview.needed||a.loadedCount!==this.lastCount)this.settledAt=null
   else this.settledAt??=now
   this.lastCount=a.loadedCount
   const ready=this.settledAt!=null&&now-this.settledAt>950
   const state=!this.getFlight()?.paused?'Following flight':ready?'Ready':loading?number(loading)+' loading':'Refining…'
   set($('globeStatus'),range(w.overview.radius)+' radius · '+number(r.mainBefore)+' flight tiles · '+state)
   $('revealFlight').disabled=!r.globe
   return
  }
  const rows=[]
  const row=(name,value)=>rows.push([name,String(value)])
  const memory=number(Math.round((w.surface?.memoryBytes??w.photo.totalMemoryUsageInBytes)/MiB))+' MiB'
  const bytes=this.traffic.label
  const only=w.overview?.active?number(r.only):'Off'
  let title='Tile activity',help
  this.root.classList.toggle('held',!!a.hold)
  if(a.hold){
   title='Globe preview'
   row('3D streaming','Paused')
   row('From memory',fraction(r.prepared,r.main))
   row('Globe transfer',this.globeBytes)
   row('Extra data',bytes)
   help='Only the globe has requested 3D tiles. Turn the camera to see the ground already in memory. Earlier requests may finish. A browser cache hit can make the transfer small. Load full detail to compare.'
  }else if(phase==='reveal'){
   title='Globe reuse'
   row('Nearby',ratio(r.nearReady,r.near))
   row('Full view',ratio(r.prepared,r.main))
   row('Coarser base',number(r.coarse))
   row('Extra data',bytes)
   help='Counts exact tiles already in memory at reveal. Nearby uses tile centers within '+range(this.radius)+' of the original position. Full view includes the horizon. The globe drew '+number(r.drawn)+' of these tiles directly. Coarser base counts additional tiles with a less detailed version in the preview. Globe transfer was '+this.globeBytes+'.'
  }else if(phase==='away'){
   title='Turn away'
   row('From globe',fraction(r.fromGlobe,r.main))
   row('Still in memory',fraction(r.kept,r.original))
   row('Turn data',bytes)
   help='From globe counts tiles in the flight view that appeared only in the globe just before the turn. Still in memory counts original flight tiles kept in memory.'
  }else if(phase==='back'){
   title='Return view'
   row('Reused',fraction(r.reused,r.original))
   row('Loaded again',number(r.again))
   row('Return data',bytes)
   help='Reused counts original tiles still in memory and visible again. Loaded again counts original tiles now visible after eviction. Return data also includes new angles and finer levels of detail.'
  }else{
   row('Flight view',number(r.main))
   row('Globe only',only)
   if(w.overview?.active)row('Globe radius',range(w.overview.radius))
   row('Tile memory',memory)
   help='Globe only counts tiles selected by the globe outside the current flight selection. Memory is an estimate for both views. Turn 180° and return, or open Globe test in a new tab to start with just the globe.'
  }
  if(!a.hold)row('Loading',number(loading))
  if(phase!=='watch')help+=w.mode==='terrain'?' Data counts completed imagery, terrain and building payloads.':' Data estimates completed Google tile transfers. A plus means some sizes are missing. A dash means the total is unknown.'
  if(!this.getFlight()?.paused)help+=' The aircraft may move during the test.'
  set($('tileHeading'),title)
  set(this.help,help)
  this.test.disabled=!a.hold&&(!r.main||this.getFlight()?.progress<1||Math.abs(diff(w.cam.a,w.target.a))>2)
  set(this.test,a.hold?'Load full detail':phase==='away'?'Return':'Turn 180°')
  if(this.list.childElementCount!==rows.length*2){
   this.list.replaceChildren(...rows.flatMap(()=>[document.createElement('dt'),document.createElement('dd')]))
  }
  for(const [i,[name,value]] of rows.entries()){
   set(this.list.children[i*2],name)
   set(this.list.children[i*2+1],value)
  }
 }
}
