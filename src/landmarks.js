import {ecef} from './earth/geodesy.js'
import {clamp,diff,greatCircle} from './motion.js'
const root='/data/landmarks/'
const radians=Math.PI/180
const cellCache=new Map()
async function file(name){
 if(!cellCache.has(name)){
  const request=fetch(root+name+'.json').then(r=>{if(!r.ok)throw Error('Landmarks unavailable');return r.json()})
  cellCache.set(name,request)
  request.catch(()=>cellCache.delete(name))
  if(cellCache.size>25)cellCache.delete([...cellCache.keys()].find(k=>k!=='index'))
 }
 return cellCache.get(name)
}
export function localCells(f,reach=135){
 const d=reach/110,lon=d/Math.max(.006,Math.cos(Math.min(89.75,Math.abs(f.lat)+d)*radians))
 const rows=[clamp(Math.floor((f.lat-d+90)/5),0,35),clamp(Math.floor((f.lat+d+90)/5),0,35)]
 const keys=new Set()
 for(let row=rows[0];row<=rows[1];row++){
  for(let col=Math.floor((180+f.lon-lon)/5);col<=Math.floor((180+f.lon+lon)/5);col++)keys.add(row+'_'+((col%72+72)%72))
 }
 return [...keys]
}
export function nearbyLandmarks(rows,f,limit=132){
 const scale=Math.max(.005,Math.cos(f.lat*radians)),all={a:[],t:[],m:[]}
 for(const [kind,lat,lon,height,name,rank,z] of rows){
  if(Math.abs(lat-f.lat)>limit/109||Math.abs(diff(f.lon,lon))*scale>limit/82)continue
  const p={kind,lat,lon,name,rank,z,height}
  p.km=greatCircle(f,p).km
  if(p.km>limit)continue
  if(kind==='m'){
   if(height!=null&&height<500&&p.km>17)continue
   p.score=clamp((height||1000)/2400,0,2)+.18*rank-.02*p.km
  }else if(kind==='t'){
   if(rank<120000&&p.km>40||rank<350000&&p.km>72)continue
   p.score=1.65+.65*Math.log10(Math.max(32000,rank)/180000)-.023*p.km
  }else{
   if(p.km>(rank?77:41))continue
   p.score=1.38+rank*1.07-.032*p.km
  }
  all[kind].push(p)
 }
 return Object.entries(all).flatMap(([kind,list])=>list.sort((a,b)=>b.score-a.score).slice(0,kind==='m'?180:85))
}
// Map a WGS84 point into CSS pixels using the same view/projection as the terrain.
export function projectLabel(m,p,width,height){
 const w=m[3]*p.x+m[7]*p.y+m[11]*p.z+m[15]
 if(w<.1)return
 const x=(m[0]*p.x+m[4]*p.y+m[8]*p.z+m[12])/w
 const y=(m[1]*p.x+m[5]*p.y+m[9]*p.z+m[13])/w
 if(Math.abs(x)>1||Math.abs(y)>1)return
 return {x:(1+x)*width*.5,y:(1-y)*height*.5,distance:w}
}
const overlap=(a,b)=>a.l<b.r&&a.r>b.l&&a.t<b.b&&a.b>b.t
function label(kind,name,range){
 const el=document.createElement('span')
 el.className='geolabel '+kind
 const title=document.createElement('strong'),distance=document.createElement('small')
 title.textContent=name;distance.textContent=range
 el.append(title,distance)
 return el
}
export class TerrainLabels{
 constructor(world){
  this.w=world
  this.root=document.getElementById('landmarks')
  this.focus=null;this.entries=[];this.visible=new Map()
  this.seq=0
  this.measure=document.createElement('canvas').getContext('2d')
  this.measure.font='600 13px Inter, Arial'
 }
 clear(){
  this.controller?.abort()
  this.enabled=false;this.pending=false;this.seq++;this.focus=null;this.entries=[];this.hide()
 }
 hide(){
  if(this.visible.size)this.root.replaceChildren()
  this.visible.clear()
 }
 async load(f){
  const seq=++this.seq
  this.controller?.abort()
  const {signal}=this.controller=new AbortController()
  this.focus={...f};this.pending=true
  try{
   const {cells}=await file('index')
   const keys=localCells(f).filter(k=>cells[k])
   const list=await Promise.all(keys.map(file))
   if(seq!==this.seq)return
   const candidates=nearbyLandmarks(list.flat(),f)
   const prepare=p=>{
    if(p.z!=null)p.position=ecef(p.lat,p.lon,p.z)
    p.key=p.kind+p.name+p.lat.toFixed(3)+'/'+p.lon.toFixed(3)
    p.half=Math.min(118,Math.max(28,this.measure.measureText(p.name).width*.5+7))
   }
   for(const p of candidates)prepare(p)
   this.entries=candidates
   // Some source records have no DEM height. Keep them in the data, and
   // resolve heights on demand from the same world terrain as the aircraft.
   const missing=candidates.filter(p=>p.z==null)
   if(missing.length){
    const heights=await this.w.service.sample(missing.map(({lat,lon})=>({lat,lon})),signal)
    if(seq!==this.seq)return
    for(const [i,height] of heights.entries())if(Number.isFinite(height)){
     missing[i].z=height;prepare(missing[i])
    }
   }
  }catch{if(seq===this.seq&&!this.entries.length)this.w.notice('Place names unavailable here.')}
  finally{if(seq===this.seq)this.pending=false}
 }
 update(f,flight,airTraffic=[]){
  const w=this.w
  const show=this.enabled&&flight.progress>=1&&!w.focusPoint&&w.magnification<1.17
  if(!show){this.hide();return}
  if(!this.focus||!this.pending&&greatCircle(this.focus,f).km>7)this.load(f)
  const {C,width,height,scene}=w,cam=scene.camera
  const mat=C.Matrix4.multiply(cam.frustum.projectionMatrix,cam.viewMatrix,new C.Matrix4())
  const limit=width<660?2:width<1480?4:6
  const horizon=Math.sqrt(12.742*Math.max(0,flight.cameraHeight))
  const candidates=[]
  for(const p of [...airTraffic,...this.entries]){
   if(!p.position)continue
   const q=projectLabel(mat,p.position,width,height)
   if(!q||q.y<92||q.x<p.half+14||q.x>width-p.half-14||q.y>height-62)continue
   const km=p.range??greatCircle(f,p).km
   if((p.kind!=='traffic'&&km>horizon+Math.sqrt(12.742*Math.max(0,p.height||0)))||km<.06)continue
   if(p.kind==='traffic')q.y-=3+(p.gap||0)
   if(q.y<80)continue
   const priority=p.score+(this.visible.has(p.key)?.67:0)-Math.abs(q.x/width-.5)*.24
   candidates.push({p,q,km,priority})
  }
  const span=Math.min(width*.52,flight.apparent*.52)
  const taken=[
   {l:width*.5-span,r:width*.5+span,t:height*.5-span*.255-10,b:height*.5+span*.235+22},
   {l:0,r:width<680?width:437,t:height-(width<680?275:239),b:height}
  ]
  if(w.overview?.active&&w.overview.bounds)taken.push(w.overview.bounds)
  const visible=new Map(),types={m:0,t:0,a:0,traffic:0},names=new Set()
  for(const {p,q,km} of candidates.sort((a,b)=>b.priority-a.priority)){
   if(visible.size>=limit)break
   if(types[p.kind]>=(p.kind==='m'||p.kind==='t'?3:2)||names.has(p.name))continue
   const box={l:q.x-p.half-25,r:q.x+p.half+25,t:q.y-66,b:q.y+12}
   if(taken.some(other=>overlap(box,other)))continue
   const range=km<1?Math.round(km*1000)+' m':km<10?km.toFixed(1)+' km':Math.round(km)+' km'
   let node=this.visible.get(p.key)
   if(!node){
    node=label(p.kind,p.name,range);this.root.append(node)
   }else if(node.lastChild.textContent!==range)node.lastChild.textContent=range
   node.style.transform='translate3d('+q.x.toFixed(1)+'px,'+q.y.toFixed(1)+'px,0) translate(-50%,-100%)'
   taken.push(box);visible.set(p.key,node);types[p.kind]++;names.add(p.name)
  }
  for(const [key,n] of this.visible)if(!visible.has(key))n.remove()
  this.visible=visible
 }
}
