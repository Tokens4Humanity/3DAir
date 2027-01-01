import L from 'leaflet'
import {mapImagery,readMapImage} from './earth/raster.js'
import {mapCredits} from './earth/credits.js'
import 'leaflet/dist/leaflet.css'
import {Track,wrap,diff,clamp,ease,aircraftAltitude,displayedAltitude} from './motion.js'
import {displayCall,typeInfo} from './catalog.js'
import {resolveModel} from './model-options.js'
const $=id=>document.getElementById(id)
window.L=L
const icon=new Path2D('M0 -15 C1.2 -15 2 -12 2 -10 L2 -4 13 3 13 5 2 2 1.5 9 5 12 5 13.5 0 12 -5 13.5 -5 12 -1.5 9 -2 2 -13 5 -13 3 -2 -4 -2 -10 C-2 -12 -1.2 -15 0 -15Z')
function text(ctx,value,x,y,style='550 12px Inter',color='white'){
 ctx.font=style;ctx.textAlign='center';ctx.textBaseline='middle'
 ctx.lineWidth=3.4;ctx.lineJoin='round';ctx.strokeStyle='rgba(12,26,38,.68)';ctx.strokeText(value,x,y)
 ctx.fillStyle=color;ctx.fillText(value,x,y)
}
function plane(ctx,x,y,f,focus,valid,scale){
 ctx.save();ctx.translate(x,y)
 if(focus){
  ctx.beginPath();ctx.arc(0,0,20,0,Math.PI*2);ctx.fillStyle='#135be7';ctx.fill()
  ctx.lineWidth=1.5;ctx.strokeStyle='white';ctx.stroke()
 }
 ctx.rotate(f.track*Math.PI/180);ctx.scale(scale,scale)
 ctx.fillStyle=focus?'white':valid?'#ffcd36':'#e2e8ef'
 ctx.lineWidth=focus?1:1.55;ctx.strokeStyle=focus?'#104bbd':'rgba(34,35,30,.93)'
 ctx.lineJoin='round';ctx.shadowColor='#0610218c';ctx.shadowBlur=3;ctx.shadowOffsetY=2
 ctx.stroke(icon);ctx.shadowBlur=ctx.shadowOffsetY=0;ctx.fill(icon)
 ctx.restore()
}
export async function makeMap(start,library,choose,changed,phone=false){
 await new Promise((ok,fail)=>{const s=document.createElement('script');s.src='/vendor/geowatch-satellite.js';s.onload=ok;s.onerror=fail;document.head.appendChild(s)})
 const map=L.map('map',{attributionControl:false,zoomControl:false,zoomAnimation:false,fadeAnimation:false,zoomSnap:0,zoomDelta:1,minZoom:2,maxZoom:17,worldCopyJump:true,preferCanvas:true}).setView([start.lat,start.lon],start.zoom,{animate:false})
 const satellite=window.geowatchSatellite(mapImagery,readMapImage,mapCredits($('imageryCredit'))).addTo(map)
 const layer=document.createElement('canvas')
 Object.assign(layer.style,{position:'absolute',inset:'0',width:'100%',height:'100%',pointerEvents:'none',zIndex:600})
 $('map').appendChild(layer)
 const ctx=layer.getContext('2d')
 // Retain a single, screen-sized selection until the exterior spans the marker.
 const pin=document.createElement('canvas')
 pin.width=pin.height=144
 pin.setAttribute('aria-hidden','true')
 Object.assign(pin.style,{position:'absolute',top:'50%',left:'50%',width:'48px',height:'48px',margin:'-24px',pointerEvents:'none'})
 const ink=pin.getContext('2d');ink.scale(3,3)
 plane(ink,24,24,{track:0},true,true,1.03)
 pin.hidden=true
 $('world').insertBefore(pin,$('orbit'))
 const hover=$('hover')
 let dpr,w,h,nearby=[],flights=new Map(),hit=[],focus,travel=null,paused=false,tagged=false,all=false,mouse=null,region
 let towns=[],spaced=true,trail=true,lastSelected,hoverKey
 let mapFlight=null,following=false,position=null,offset=L.point(0,0),dirty=false
 if(phone){
  all=true
  $('allTraffic').checked=true
  $('allTraffic').closest('label').hidden=true
 }
 const resize=()=>{
  dpr=Math.min(devicePixelRatio,2.25);w=map.getSize().x;h=map.getSize().y
  layer.width=Math.round(w*dpr);layer.height=Math.round(h*dpr)
  ctx.setTransform(dpr,0,0,dpr,0,0)
 }
 resize()
 function names(){
  const {lat,lng}=map.getCenter(),z=map.getZoom(),b=map.getBounds()
  nearby=[]
  if(z<4)return
  const pad=[]
  for(const a of towns){
   if(a[4]<Math.max(35000,500000*2**(5.5-z)))break
   if(a[2]<b.getSouth()||a[2]>b.getNorth()||Math.abs(diff(lng,a[3]))>Math.abs(b.getEast()-b.getWest())*.53)continue
   const pt=map.latLngToContainerPoint([a[2],lng+diff(lng,a[3])])
   if(pad.some(p=>Math.abs(p.x-pt.x)<135&&Math.abs(p.y-pt.y)<69))continue
   pad.push(pt);nearby.push(a)
   if(nearby.length>38)break
  }
 }
 const point=(f,mid=map.getCenter().lng)=>map.latLngToContainerPoint([f.lat,mid+diff(mid,f.lon)])
 function drawTrail(history,f,mid){
  if(!history?.length)return
  let prev=null
  ctx.save()
  ctx.beginPath()
  for(const sample of history.concat(f)){
   if(mapFlight?.replay&&sample.at>f.at)continue
   const p=point(sample,mid)
   if(!prev||sample.at-prev.at>140000||Math.abs(p.x-prev.x)>w*.65)ctx.moveTo(p.x,p.y)
   else ctx.lineTo(p.x,p.y)
   prev={...sample,x:p.x}
  }
  ctx.lineWidth=4;ctx.strokeStyle='#0a1e4baf';ctx.stroke()
  ctx.lineWidth=2;ctx.strokeStyle='#6be4ff';ctx.stroke()
  ctx.restore()
 }
 function redraw(time){
  if(paused||(mapFlight&&!dirty))return
  const z=map.getZoom(),mid=map.getCenter().lng
  ctx.clearRect(0,0,w,h)
  if(mapFlight){
   dirty=false
   // The map stays interactive. Only the chosen track is drawn in this view.
   const f=position
   if(trail)drawTrail(mapFlight.replay||mapFlight.track.history,f,mid)
   const {x,y}=point(f,mid)
   plane(ctx,x,y,f,true,true,1.04)
   if(tagged)text(ctx,displayCall(f),x,y-33)
   return
  }
  const isTravel=!!travel
  if(region&&!isTravel&&z<8){
   const p=point(region,mid)
   const r=region.r*1852*256*2**z/(40075016.69*Math.cos(region.lat*Math.PI/180))
   ctx.beginPath();ctx.arc(p.x,p.y,r,0,Math.PI*2)
   ctx.lineWidth=1.5;ctx.setLineDash([6,7]);ctx.strokeStyle='rgba(255,255,255,.55)';ctx.stroke();ctx.setLineDash([])
  }
  hit=[]
  const occupied=new Map(),scale=clamp(.65+(z-6)*.12,.65,1.22)
  const step=Math.ceil(27*scale)
  const sorted=isTravel?[]:[...flights.values()]
  const focused=flights.get(focus||lastSelected)
  if(!isTravel&&focused){
   sorted.splice(sorted.indexOf(focused),1);sorted.unshift(focused)
   if(trail)drawTrail(focused.history,focused.sample(time),mid)
  }
  for(const tr of sorted){
   const f=tr.sample(time)
   const valid=!!tr.model?.key
   if(!valid&&!all)continue
   const {x,y}=point(f,mid)
   if(x< -18||y< -18||x>w+18||y>h+18)continue
   const bx=Math.floor(x/step),by=Math.floor(y/step)
   let skip=false
   if(spaced&&z<13){
    for(let i=bx-1;i<=bx+1&&!skip;i++)for(let j=by-1;j<=by+1;j++){
     const block=occupied.get(i*2048+j)
     if(block&&block.some(p=>(p.x-x)**2+(p.y-y)**2<step*step)){skip=true;break}
    }
   }
   if(skip)continue
   const bucket=bx*2048+by
   if(!occupied.has(bucket))occupied.set(bucket,[])
   const location={x,y,f,valid,report:tr.current,model:tr.model}
   occupied.get(bucket).push(location)
   hit.push(location)
  }
  const labels=[]
  function label(value,x,y,style,color,begin=0,limit=1){
   ctx.font=style
   const half=ctx.measureText(value).width/2+6
   if(x<half||x>w-half)return
   for(let j=begin;j<limit;j++){
    const yy=y+[0,23,-23,41,-41][j]
    if(yy<12||yy>h-12||hit.some(p=>Math.abs(p.x-x)<half+13*scale&&Math.abs(p.y-yy)<10+12*scale))continue
    if(labels.some(p=>Math.abs(p.x-x)<p.half+half&&Math.abs(p.y-yy)<21))continue
    labels.push({x,y:yy,half})
    text(ctx,value,x,yy,style,color)
    return
   }
  }
  if(!isTravel)for(const [name,,lat,lon,pop] of nearby){
   const p=point({lat,lon},mid)
   label(name,p.x,p.y,pop>600000?'650 16px Inter':'570 12px Inter',pop>600000?'#fff':'#ffffffde',0,3)
  }
  for(const p of hit){
   if(p.f.id===focus)continue
   plane(ctx,p.x,p.y,p.f,false,p.valid,scale)
   if(tagged)label(displayCall(p.f),p.x,p.y,'600 10.5px Inter','white',1,3)
  }
  const picked=hit.find(p=>p.f.id===focus)
  if(picked){plane(ctx,picked.x,picked.y,picked.f,true,picked.valid,1.04)}
  if(travel){
   const {x,y}=point(travel(),mid)
   plane(ctx,x,y,travel(),true,true,1.03)
  }
  if(mouse&&!map.dragging.moving()&&!isTravel)hoverAt(mouse)
 }
 function pick(p){
  let best=null,dist=matchMedia('(pointer:coarse)').matches?26:19
  for(const t of hit){let d=Math.hypot(p.x-t.x,p.y-t.y);if(d<dist){best=t;dist=d}}
  return best
 }
 function hoverAt(p){
  const obj=pick(p)
  focus=obj?.f.id;hover.hidden=!obj
  $('map').style.cursor=obj?'pointer':''
  if(!obj)return
  const f=obj.f,id=obj.model
  const key=f.id+'/'+id.type+'/'+id.key+'/'+Math.round(displayedAltitude(f))
  if(hoverKey!==key){
  hoverKey=key
  const title=document.createElement('b'),desc=document.createElement('small')
  title.textContent=[displayCall(f),id.airline].filter(Boolean).join(' · ')
  desc.textContent=id.name+' · '+Math.round(displayedAltitude(f)).toLocaleString('en-US')+' ft'+(!obj.valid?' · Map only':id.approx?' · Approximate 3D':'')
  hover.replaceChildren(title,desc)
  }
  const limit=hover.offsetWidth/2+8
  const below=obj.y<112
  hover.classList.toggle('below',below)
  hover.style.left=clamp(obj.x,limit,w-limit)+'px';hover.style.top=obj.y+'px'
 }
 function clear(){focus=null;mouse=null;hover.hidden=true;$('map').style.cursor=''}
 map.on('mousemove',e=>{if(phone||travel||e.originalEvent.buttons)return;mouse=e.containerPoint;hoverAt(mouse)})
 map.on('mouseout dragstart zoomstart',clear)
 map.on('click',e=>{if(!travel&&!mapFlight){const o=pick(e.containerPoint);if(o)choose(o.report);else lastSelected=null}})
 map.on('moveend',()=>{if(!mapFlight&&!travel&&!paused){names();changed()}})
 map.on('resize',()=>{resize();names()})
 $('plus').onclick=()=>map.zoomIn(1,{animate:false})
 $('minus').onclick=()=>map.zoomOut(1,{animate:false})
 $('spacing').onchange=e=>spaced=e.target.checked
 $('trails').onchange=e=>trail=e.target.checked
 $('labels').onchange=e=>tagged=e.target.checked
 $('allTraffic').onchange=e=>all=e.target.checked
 function follow(enabled){
  following=enabled
  $('centerPlane').setAttribute('aria-pressed',String(enabled))
 }
 function centerFlight(zoom=map.getZoom()){
  if(!mapFlight||!following)return
  const {lat,lon}=position,mid=map.getCenter().lng
  const target=map.project([lat,mid+diff(mid,lon)],zoom).add(offset)
  if(zoom!==map.getZoom()||target.distanceTo(map.project(map.getCenter(),zoom))>=1){
   map.setView(map.unproject(target,zoom),zoom,{animate:false})
  }
 }
 function fitFlight(zoom){
  if(!mapFlight)return
  // Center the aircraft in the exposed map, including a short landscape phone.
  const card=$('card').getBoundingClientRect()
  const buttons=$('mapButtons').getBoundingClientRect()
  const beside=h<510&&buttons.left-card.right>75
  offset=beside?L.point((w-card.right-buttons.left)/2,20):L.point(0,(h-card.top-50)/2)
  dirty=true
  centerFlight(zoom)
 }
 if(phone){
  new ResizeObserver(()=>fitFlight()).observe($('card'))
  map.on('resize',()=>fitFlight())
  map.on('move',()=>{dirty=true})
  map.on('zoomend',()=>centerFlight())
  map.on('dragstart',()=>{if(mapFlight)follow(false)})
  $('centerPlane').onclick=()=>{follow(!following);centerFlight()}
 }
 return {
  map,redraw,focusAt:point,setTowns(data){towns=data;names()},
  showFlight(a,f){
   clear();hit=[];mapFlight=a;position=f
   $('centerPlane').hidden=false
   follow(true)
   fitFlight(Math.max(map.getZoom(),11))
   redraw(Date.now())
  },
  moveFlight(f){
   if(position.lat!==f.lat||position.lon!==f.lon||position.track!==f.track)dirty=true
   position=f
   centerFlight()
  },
  region(){const {lat,lng}=map.getCenter();const r=clamp(Math.round(map.distance(map.getCenter(),map.getBounds().getNorthEast())/1852*1.14),32,250)
   return {lat:+lat.toFixed(2),lon:+wrap(lng).toFixed(2),r}},
  update(data,r){
   const current=flights;flights=new Map();region=r
   for(const f of data.sort((a,b)=>Number(!!typeInfo(b.type).key)-Number(!!typeInfo(a.type).key)||(b.baro??0)-(a.baro??0))){
    const tr=current.get(f.id)??new Track(f)
    tr.update(f)
   tr.model=resolveModel(tr.current,library)
    flights.set(f.id,tr)
   }
  },
  track(id){return flights.get(id)},
  retain(track){
   lastSelected=track.current.id
   if(track.current.onGround){flights.delete(lastSelected);return}
   if(flights.has(lastSelected))flights.set(lastSelected,track)
  },
  visible(){return hit},records(){return [...flights.values()].map(t=>t.current)},
  locate(lat,lon,zoom=8.5){map.setView([lat,lon],zoom,{animate:false})},
  transfer(f){
   // Compute the shared nadir footprint in ground metres. At street zoom a
   // narrower lens maintains the scale while the camera is above the aircraft.
   const altitude=Math.max(0,aircraftAltitude(f))
   const scale=h*40075016.69*Math.cos(f.lat*Math.PI/180)/256
   const halfFov=(w<h?47:33)*Math.PI/360
   const aim=2720+altitude
   const endZoom=clamp(Math.log2(scale/(2*aim*Math.tan(halfFov))),map.getZoom(),map.getMaxZoom())
   const footprint=scale/2**endZoom
   const range=clamp(footprint/(2*Math.tan(halfFov))-altitude,950,34000)
   return {endZoom,footprint,range}
  },
  marker(frame){
   if(!frame||frame.progress>=1||frame.apparent>57){pin.hidden=true;return}
   const x=ease(clamp((frame.apparent-14)/43,0,1))
   pin.hidden=false
   pin.style.opacity=String(1-x)
   pin.style.transform='rotate('+frame.angle+'deg) scale('+(1-.38*x)+')'
  },
  async approach(getFlight,valid,duration,transfer){
   clear();travel=getFlight;satellite.flying=true
   map.dragging.disable();map.scrollWheelZoom.disable();map.doubleClickZoom.disable();map.touchZoom.disable();map.keyboard.disable()
   const start=performance.now(),p=map.getCenter(),from=map.getZoom()
   const {endZoom}=transfer
   const origin=map.project(p,from)
   return new Promise(resolve=>{
    function step(now){
     if(!valid()){resolve();return}
     const t=duration?ease(clamp((now-start)/duration,0,1)):1
     const f=getFlight()
     const z=from+(endZoom-from)*t
     const target=map.project([f.lat,p.lng+diff(p.lng,f.lon)],from)
     const mid=target.add(origin.subtract(target).multiplyBy((1-t)*2**(from-z)))
     map.setView(map.unproject(mid,from),z,{animate:false})
     redraw(Date.now())
     if(t<1)requestAnimationFrame(step)
     else resolve()
    }
    requestAnimationFrame(step)
   })
  },
  followWhileLoading(f){
   const p=map.getCenter()
   const lon=p.lng+diff(p.lng,f.lon)
   if(map.distance([f.lat,lon],p)>.35)map.setView([f.lat,lon],map.getZoom(),{animate:false})
  },
  pause(){paused=true;satellite.suspend(true)},
  restore(p,z){
   if(mapFlight){
    mapFlight=null;position=null;offset=L.point(0,0)
    $('centerPlane').hidden=true
   }
   pin.hidden=true;map.setView(p,z,{animate:false});travel=null;paused=false;satellite.flying=false;satellite.suspend(false)
   map.dragging.enable();map.scrollWheelZoom.enable();map.doubleClickZoom.enable();map.touchZoom.enable();map.keyboard.enable()
   names();clear()
  }
 }
}
