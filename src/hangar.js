import {hasLibrary,availableModel} from './aircraft-files.js'
import editableTypes from './editable-types.json' with {type:'json'}
import {houseId} from './house-layout.js'
import {WheelAim,panAnchor} from './zoom.js'
import {maxDetail} from './view.js'
import {markable} from './schemes.js'
import {orbitDelta,arrowDelta} from './drag.js'
import {cameraFit,silhouette} from './fit.js'
import {createIcons,Download,ArrowUpRight,ArrowLeft,ChevronDown,ChevronLeft,ChevronRight,Link,Info,Search,X,Paintbrush,PlaneLanding,RotateCcw,MoveHorizontal,Plane,Minus,Plus} from 'lucide'
import * as T from 'three'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
import {Aircraft} from './aircraft.js'
import {planEnvironment,primeStudio,yieldToBrowser} from './aircraft-programs.js'
import {hangarIndex,lookup,fromParams,cleanName,assemblyFor,suggestedExterior} from './hangar-index.js'
import {loadExterior,requestType,sendSelection} from './model-options.js'
import {studioShadow} from './studio-shadow.js'
import {StudioLighting} from './studio-lighting.js'
import {StudioControls} from './studio-controls.js'
import {InspectionTargets} from './studio-inspect.js'
import {EngineAudio} from './engine-audio.js'
import {createElement,Sun,Moon,Fan,SlidersHorizontal,Scan,Box} from 'lucide'
import {clamp,ease,diff} from './motion.js'
import {deltaOperator} from './lettering.js'
createIcons({icons:{Download,ArrowUpRight,ArrowLeft,ChevronDown,ChevronLeft,ChevronRight,Link,Info,Search,X,Paintbrush,PlaneLanding,RotateCcw,MoveHorizontal,Plane,Minus,Plus,Moon,Fan,SlidersHorizontal,Scan,Box}})
const $=id=>document.getElementById(id)
const canvas=$('aircraft'),box=$('filter'),list=$('list')
const radians=Math.PI/180
const params=new URLSearchParams(location.search)
const numeric=(name,fallback,min,max)=>{
 const v=params.get(name)
 return v&&Number.isFinite(+v)?clamp(+v,min,max):fallback
}
const original=params.get('reg')?.toUpperCase()
const initialView={a:-60,e:12,z:1}
let angle=numeric('a',initialView.a,-360,360),elevation=numeric('e',initialView.e,-89.96,89.96),zoom=numeric('z',1,.6,maxDetail)
const sound=new EngineAudio(true)
const parts=['spin','flaps','gear']
const requested=Object.fromEntries(parts.map(k=>[k,numeric(k,0,0,1)]))
let dark=params.get('dark')==='1'
let current,variant,base,frames,air,shadow,point,reg,loading=true,selection=0,messageTimer,menu=null,focus=-1,rows=[],queued=0
let library,standIn='',paintError=false,pendingRequest,operating=''
let vertices,lighting,controls,clock=0,lightTimer,fitCache,shadowTime=0,shadowGear,shadowFlaps
let partsView,tour,inset,roomPlan,opening
const airborne={heading:0,track:0,rate:0,roll:0,gs:350}
const wheel=new WheelAim()
const offset=new T.Vector3(),center=new T.Vector3()
function message(value,ms=2000){
 clearTimeout(messageTimer)
 $('status').hidden=!value
 $('status').textContent=value||''
 if(value&&ms)messageTimer=setTimeout(()=>message(''),ms)
}
function waitForPicture(){
 $('status').style.removeProperty('--prepared')
 if(canvas.getAttribute('aria-busy')==='true')return
 message('')
 delete canvas.dataset.ready
 canvas.setAttribute('aria-busy','true')
 opening=setTimeout(()=>message('Opening exterior…',0),220)
}
function progress(fraction){
 $('status').style.setProperty('--prepared',fraction)
}
function withoutLamps(action){
 // Match the lighting of the studio mask, including after context loss.
 lighting.lamps.visible=false
 try{action()}finally{lighting.lamps.visible=dark}
}
function prepareRoom(){
 const room=new RoomEnvironment()
 const {filter,target}=planEnvironment(air.renderer,room,.04)
 air.environment(target)
 roomPlan={room,filter}
 withoutLamps(shadow.prepare)
}
async function prepareDraws(current){
 const first=!!roomPlan
 if(first){
  const {room,filter}=roomPlan
  air.environment(filter.fromScene(room,.04))
  filter.dispose();room.dispose();roomPlan=null
 }
 await primeStudio(air,current,{room:first,progress:(done,total)=>progress(.5+.5*done/(total+1))})
}
async function preparePicture(){
 if(loading||air.renderer.getContext().isContextLost())return
 waitForPicture()
 const seq=selection
 try{
  // A view from below can skip the floor mask. The first sun shadow
  // then uses the night lamp count in its program key.
  if(dark&&shadowGear==null)shadow.prepareDepth()
  // Count links and paint first, then the GPU draws and complete frame.
  if(!await air.prepare({progress:(done,total)=>progress(.5*done/(total+1)),finalize:prepareDraws}))return
  redraw()
 }catch(err){
  if(seq!==selection)return
  // A transfer can fail after writing some rows. Keep redraws blocked
  // until a new selection has loaded a complete exterior.
  loading=true
  clearTimeout(opening)
  canvas.setAttribute('aria-busy','false')
  console.error(err);message('Couldn’t load this exterior. Select another paint or aircraft.',0)
 }
}
function render(now){
 queued=0
 if(loading||air.preparing||!air.body||document.hidden||air.renderer.getContext().isContextLost())return
 const dt=clock?clamp((now-clock)/1000,0,.125):0
 clock=now
 const state=controls.step(dt)
 if(tour)travel(now)
 air.animate(airborne,2200,now,dark?0:1,state)
 air.flash(dark?0:1,dark?now:550)
 const a=angle*radians,e=elevation*radians
 offset.set(Math.sin(a)*Math.cos(e),Math.sin(e),-Math.cos(a)*Math.cos(e)).multiplyScalar(air.span*1.6)
 const focusPoint=point||wheel.point
 const target=focusPoint?center.copy(focusPoint).applyMatrix4(air.pivot.matrixWorld):center.set(0,0,0)
 const w=innerWidth,h=innerHeight
 $('choice').classList.toggle('overModel',zoom>1.3)
 const availableW=w<=680?.88:.76
 const availableH=h<510?.545:.632
 if(!fitCache||a!==fitCache.a||e!==fitCache.e||w!==fitCache.w||h!==fitCache.h){
  fitCache={a,e,w,h,fit:cameraFit(vertices,a,e,1.6,w/h,availableW,availableH)}
 }
 const fit=fitCache.fit
 // Reserve the area above the sliders on compact screens. Change the
 // projection only, so the picked surface and saved camera stay intact.
 if(!inset){
  const top=$('choice').getBoundingClientRect().bottom+7
  const bottom=$('systems').hidden?h:$('systems').getBoundingClientRect().top-9
  const room=Math.max(60,bottom-top)
  inset=$('systems').hidden?{k:1,y:0}:{k:clamp(room/(.635*h),.27,1),y:Math.max(0,(h-bottom-top)/2)}
 }
 const squeeze=w<=680&&h>w&&zoom<=1?1:inset.k
 const fov=2*Math.atan(fit.half/(zoom*squeeze))/radians
 const centering=point?0:wheel.point?1/zoom**1.25:1
 air.camera.setViewOffset(w,h,fit.x*w*centering*squeeze,fit.y*h*centering*squeeze+inset.y,w,h)
 const changed=state.gear!==shadowGear||state.flaps!==shadowFlaps
 if(changed&&e>-.02&&(now-shadowTime>75||!controls.moves.gear&&!controls.moves.flaps||shadowGear==null)){
  withoutLamps(shadow.capture)
  shadowTime=now;shadowGear=state.gear;shadowFlaps=state.flaps
 }
 shadow.update(e,dark)
 const pulse=lighting.update(now,offset,state.gear,zoom)
 air.render(offset,fov,target)
 sound.update({aim:focusPoint,radius:Math.max(.41,1/zoom),power:Math.max(1,zoom*.41),rpm:state.spin})
 positions()
 if(canvas.getAttribute('aria-busy')==='true'){
  // Present the new background together with the matching aircraft lights.
  document.documentElement.classList.toggle('dark',dark)
  clearTimeout(opening);message('')
  canvas.dataset.ready=variant.id;canvas.setAttribute('aria-busy','false')
  $('info').disabled=$('download').disabled=$('copy').disabled=false
 }
 if(controls.moving||tour||pulse===0)redraw()
 else{
  clock=0
  if(pulse)lightTimer=setTimeout(redraw,pulse)
 }
}
function redraw(){
 clearTimeout(lightTimer)
 if(!queued&&!document.hidden)queued=requestAnimationFrame(render)
}
document.addEventListener('visibilitychange',()=>{clock=0;redraw()})
function resize(){
 if(!air)return
 inset=null
 const w=innerWidth,h=innerHeight
 const dpr=Math.min(Math.max(1,devicePixelRatio),Math.sqrt(8294400/(w*h)))
 air.resize(w,h,dpr)

 redraw()
}
function save(){
 if(loading)return
 const p=new URLSearchParams({model:variant.id})
 if(standIn)p.set('for',standIn)
 if(dark)p.set('dark','1')
 for(const part of parts)if(controls.goal[part])p.set(part,String(+controls.goal[part].toFixed(3)))
 if(base&&(!variant.plain||air?.lettered))p.set('base','1')
 if(reg||params.has('reg'))p.set('reg',reg)
 if(operating)p.set('operator',operating)
 if(angle!==initialView.a)p.set('a',angle.toFixed(2))
 if(elevation!==initialView.e)p.set('e',elevation.toFixed(2))
 if(zoom!==1)p.set('z',zoom.toFixed(4))
 if(wheel.point)p.set('anchor',wheel.point.toArray().map(n=>n.toFixed(5)).join(','))
 if(point)p.set('point',point.toArray().map(n=>n.toFixed(4)).join(','))
 history.replaceState(null,'',location.pathname+'?'+p)
}
function chooseView(a,e,z=1){
 tour=null
 angle=a;elevation=e;zoom=z;point=null;wheel.reset();redraw();save()
}
function orbit(da,de){
 tour=null
 angle=(angle+da)%360;elevation=clamp(elevation+de,-89.95,89.95);redraw()
}
function scale(factor,mouse){
 if(loading)return
 tour=null
 const before=zoom
 zoom=clamp(zoom*factor,.6,maxDetail)
 if(point&&zoom<=1){point=null;wheel.reset()}
 else if(!point)wheel.adjust(air,before,zoom,mouse)
 redraw()
}
function inspect(x,y){
 if(loading)return
 const spot=air.pick(x/innerWidth*2-1,1-y/innerHeight*2)
 if(!spot){chooseView(angle,elevation);return}
 wheel.reset();point=spot;zoom=zoom>1.6?zoom:4;redraw();save()
}
function focusPart(name){
 if(loading||!partsView.available(name))return
 const goal=partsView.view(name,vertices,innerWidth,innerHeight)
 const from=point||wheel.point||new T.Vector3()
 tour={a:angle,e:elevation,z:zoom,start:performance.now(),from:from.clone(),goal}
 point=from.clone();wheel.reset()
 if(matchMedia('(prefers-reduced-motion: reduce)').matches)travel(tour.start+1000)
 redraw()
}
function travel(now){
 const {start,goal,from,a,e,z}=tour
 const t=ease(clamp((now-start)/820,0,1))
 point.lerpVectors(from,goal.point,t)
 angle=a+diff(a,goal.a)*t;elevation=e+(goal.e-e)*t
 const wide=Math.min(.99,from.distanceTo(goal.point)/air.span*2)
 zoom=z**(1-t)*goal.z**t/(1+Math.min(z,goal.z)*wide*4*t*(1-t))
 if(t>=1){angle=goal.a;zoom=goal.z;tour=null;save()}
}
function updateLabels(){
 $('title').textContent=current.name
 const notice=standIn===current.type?'Original exterior unavailable. Showing another '+current.type+'.':
  standIn?(standIn==='UNKNOWN'||standIn==='ZZZZ'?'Unknown type':standIn+' unavailable')+' · Showing '+current.type:
  paintError?'Paint file unavailable. Showing '+(air.house&&!base?'the 3DAir livery.':'base finish.'):''
 $('standIn').hidden=!notice
 $('standIn').textContent=notice
 $('airline').textContent=air.house&&!base?'3DAir livery':air.lettered&&!base&&!variant.op?reg:base||!variant.op?(variant.original?'Original exterior':'Base finish'):variant.label+(variant.note?' · '+variant.note:'')
 $('coat').disabled=current.variants.length<=1
 $('paint').disabled=!air.hasPaint&&!current.variants.some(v=>v.op||v.house)
 $('paint').setAttribute('aria-pressed',String(!!air.painted))
 controlLabels()
 document.title=current.name+' · 3DAir'
 const kind=variant.detail?'Detailed FlightGear exterior adapted from LiveSFO.':variant.profile?'Modeled from reference dimensions.':
  variant.model.source?'Adapted from '+variant.model.source+'.':'FlightGear exterior via the Flightradar24 collection.'
 $('desc').textContent=current.name
 $('subtitle').textContent=current.type+' · '+$('airline').textContent+(notice?' · '+notice:'')
 $('source').textContent=kind+(variant.detail?' '+variant.detail.label+'.':'')+(variant.op&&!base&&variant.op!==variant.label?' Airline code '+variant.op+'.':'')
 $('stock').textContent=air.house&&!base?'3DAir’s illustrated finish is independent of the aircraft operator.'+(air.lettered&&reg?' Registration '+reg+'.':''):variant.wrap&&!base?'Illustrated airline livery drawn in this browser.'+(air.lettered&&reg?' Registration '+reg+'.':''):variant.displayOnly?'Archived finish, excluded from live matching.':variant.historical&&!base?'This is a historical scheme.':
  air.lettered&&reg&&!base?'The browser has applied registration '+reg+'.':base?'The base finish uses the aircraft’s unbranded or stock materials.':'Paint and exterior motion are applied in the browser.'
 $('modelLicense').href=$('fileLicense').href='/license.html?model='+encodeURIComponent(variant.id)
 $('reference').href=variant.wrap?'/marks/credits.json':variant.detail?'/fleet/credits.json':variant.profile?'/data/reference-credits.json':variant.model.source&&variant.model.animated?'/data/ga-credits.json':'/data/catalog.json'
}
function pose(){
 sound.attach(air,variant)
 controls=new StudioControls(air,requested,sound.model.kind)
 partsView=new InspectionTargets(air,sound.model)
 // Keep a single framing envelope for the whole stroke, including wheel
 // extension. An aimed close-up mustn't drift as a door swings into view.
 const profile=(gear,flaps)=>{
  air.animate(airborne,2200,0,dark?0:1,{gear,flaps,phase:0})
  air.pivot.updateMatrixWorld(true)
  partsView.sample()
  return silhouette(air)
 }
 vertices=profile(0,0)
 lighting.setup(vertices,sound.model.kind)
 if(controls.enabled.gear||controls.enabled.flaps){
  if(controls.enabled.gear)profile(.4,0)
  const extended=profile(+controls.enabled.gear,+controls.enabled.flaps)
  const both=new Float32Array(vertices.length+extended.length)
  both.set(vertices);both.set(extended,vertices.length);vertices=both
 }
 fitCache=inset=null;clock=0;shadowGear=shadowFlaps=null
 for(const b of document.querySelectorAll('[data-part]'))b.disabled=!partsView.available(b.dataset.part)
 $('adjust').disabled=false
 updateLabels();preparePicture();save()
}
function controlLabels(){
 const {enabled,goal}=controls
 const name=sound.model.kind==='glider'?'Unpowered':sound.model.kind==='rotor'?'Rotor speed':sound.model.kind==='jet'?'Fan speed':'Propeller speed'
 $('driveLabel').textContent=name
 const actions={spin:['Start engines','Stop engines','E'],flaps:['Extend flaps','Retract flaps','V'],gear:['Extend landing gear','Retract landing gear','G']}
 const unavailable={spin:sound.model.kind==='glider'?'No engine':'No separate rotating parts',flaps:'No movable flaps',gear:'No retractable gear mechanism'}
 for(const part of parts){
  const button=$(part),range=$(part+'Range'),[on,off,key]=actions[part]
  button.disabled=range.disabled=!enabled[part]
  button.setAttribute('aria-pressed',String(goal[part]>0))
  button.title=enabled[part]?(goal[part]?off:on)+' ('+key+')':unavailable[part]+' on this exterior'
  range.labels[0].classList.toggle('inactive',range.disabled)
 }
 for(const b of document.querySelectorAll('[data-stop]')){
  b.disabled=!enabled.flaps
  b.setAttribute('aria-pressed',String(enabled.flaps&&Math.abs(goal.flaps-(controls.detents[b.dataset.stop]||0))<.001))
 }
 const unsupported=parts.filter(k=>!enabled[k]).map(k=>unavailable[k])
 $('equipment').textContent=(enabled.spin?'Rotation is shown at inspection speed. ':'')+
  (air.rig?.meta.archive&&enabled.flaps?'Flap hinges are estimated from the exterior. ':'')+
  (air.rig?.meta.refittedGear?'The wheel positions use Airbus dimensions. Hinge motion is estimated. ':'')+
  (air.rig?.meta.estimatedTravel?'Landing gear travel is estimated from the exterior. ':
   air.rig?.meta.reconstructedDoors?'Gear doors and hinge travel are reconstructed. ':'')+
  (unsupported.length?unsupported.join('. ')+ ' on this exterior.':'Use the sliders to hold any part at an intermediate position.')
}
function positions(){
 if($('systems').hidden)return
 for(const part of parts){
  const range=$(part+'Range'),output=$(part+'Value')
  const v=Math.round(100*controls.position[part])
  if(+range.value!==v)range.value=v
  const text=range.disabled?'—':v+'%'
  if(output.value!==text)output.value=text
 }
}
function command(part,value,scrub){
 if(loading||!controls.enabled[part])return
 if(part==='spin'&&value)sound.prime()
 controls.set(part,value,scrub)
 requested[part]=controls.goal[part]
 controlLabels();positions();redraw();save()
}
function panel(open){
 if(open===!$('systems').hidden)return
 $('systems').hidden=!open
 $('adjust').setAttribute('aria-expanded',String(open))
 inset=null;redraw()
 if(open)positions()
}
function theme(){
 if(loading)document.documentElement.classList.toggle('dark',dark)
 $('theme').setAttribute('aria-pressed',String(dark))
 $('theme').title=(dark?'Light mode':'Dark mode')+' (D)'
 $('theme').replaceChildren(createElement(dark?Sun:Moon))
 lighting?.mode(dark)
 preparePicture();save()
}
function closePicker(restore=false){
 if(!menu)return
 const previous=menu==='plane'?'choose':'coat'
 menu=null
 $('picker').hidden=true
 for(const el of [box,$('choose'),$('coat')])el.setAttribute('aria-expanded','false')
 box.removeAttribute('aria-activedescendant')
 if(restore)$(previous).focus({preventScroll:true})
}
function finishRequest(rendered){
 if(!pendingRequest)return
 const request=pendingRequest
 pendingRequest=null
 sendSelection({...request,renderType:rendered},{shown:!!rendered})
}
window.addEventListener('pagehide',()=>finishRequest())
async function load(frame,v,neutral=false,isFirst=false,source,request){
 tour=null
 finishRequest()
 pendingRequest=request
 closePicker(true)
 panel(false);sound.detach();lighting.clear()
 const seq=++selection
 const same=current===frame
 standIn=source??(same?standIn:'')
 paintError=false
 $('standIn').hidden=true
 if(!isFirst){if(!same||point){zoom=1;wheel.reset()}point=null}
 current=frame;variant=v;base=neutral||!!v.plain
 waitForPicture()
 loading=true
 $('title').textContent=frame.name
 $('airline').textContent=base?'Base finish':v.label
 $('coat').disabled=frame.variants.length<=1
 for(const id of [...parts,'info','download','copy','paint','adjust'])$(id).disabled=true
 const preset={'a320/DAL':'N357NW','a21n-delta':'N526DE','a35k-baw-rb':'G-XWBP','b77w-united':'N2136U','b764/UAL':'N76065','b764/DAL':'N839MH','a320-jbu-rb':'N708JB','a320-jetblue':'N641JB'}
 reg=standIn&&standIn!==frame.type?'':isFirst&&params.has('reg')?(markable(original)?original:''):preset[v.id]||''
 try{
  const entry={...v,name:frame.name,renderType:frame.type,brand:v.op}
  operating=entry.operating=isFirst&&!standIn?deltaOperator({...entry,operating:params.get('operator')}):''
  const result=await loadExterior(air,{...airborne,reg},entry,library,()=>seq===selection)
  if(seq!==selection||!result)return
  if(result.recovered){
   operating=''
   const alt=assemblyFor(frames,result)
   if(!alt)throw Error('Unknown alternative exterior')
   current=alt.frame;variant=alt.variant;base=alt.base
   standIn=standIn||frame.type
   if(result.approx)reg=''
   point=null;wheel.reset();zoom=1
  }else if(result.paintMissing){
   paintError=true;base=true
  }
  if(air.house&&result.paintMissing){
   const fallback=current.variants.find(p=>p.id===houseId(result))
   if(fallback){variant=fallback;base=false}
  }
  if(pendingRequest)finishRequest(current.type)
  else if(!isFirst&&(result.recovered||result.paintMissing))sendSelection(result)
  if(isFirst&&v.plain&&air.lettered&&reg&&!params.has('base'))base=false
  air.toggle(!base)
  if(isFirst&&!result.recovered&&params.has('anchor'))wheel.restore(params.get('anchor').split(',').map(Number),air.span)
  if(isFirst&&!result.recovered&&params.has('point')){
   const pos=params.get('point').split(',').map(Number)
   if(pos.length===3&&pos.every(n=>Number.isFinite(n)&&Math.abs(n)<air.span*.85))point=new T.Vector3(...pos)
  }
  loading=false;pose()
 }catch(err){
  if(seq!==selection)return
  clearTimeout(opening)
  canvas.setAttribute('aria-busy','false')
  if(pendingRequest)finishRequest()
  else if(!isFirst&&err.message==='Aircraft exterior unavailable')sendSelection(v,{shown:false,failed:true})
  console.error(err);message('Couldn’t load this exterior. Select another paint or aircraft.',0)
 }
}
function switchCoat(){
 if(loading)return
 if(!air.hasPaint){
  const next=current.variants.find(v=>v.op&&v.key===variant.key&&!v.detail)||current.primary
  if(next.op||next.house)load(current,next)
  return
 }
 base=!base
 air.toggle(!base);updateLabels();preparePicture();save()
}
function nextFinish(frame){
 return frame.variants.find(v=>variant.house?v.house&&!v.original:v.op&&v.op===variant.op&&!v.displayOnly)||frame.primary
}
function step(n){
 if(!current)return
 const index=(frames.indexOf(current)+n+frames.length)%frames.length,f=frames[index]
 const next=nextFinish(f)
 load(f,next,base&&!variant.plain)
}
function highlight(i,scroll=true){
 if(!rows.length)return
 rows[focus]?.el.setAttribute('aria-selected','false')
 focus=(i+rows.length)%rows.length
 const el=rows[focus].el
 el.setAttribute('aria-selected','true')
 box.setAttribute('aria-activedescendant',el.id)
 if(scroll)el.scrollIntoView({block:'nearest'})
}
function updatePicker(){
 list.replaceChildren();rows=[];focus=-1
 const query=box.value
 function add(title,sub,click,active){
  const el=document.createElement('button'),name=document.createElement('span'),note=document.createElement('small')
  name.textContent=title;note.textContent=sub;el.append(name,note);el.tabIndex=-1
  el.role='option';el.id='row-'+rows.length;el.setAttribute('aria-selected','false')
  el.onclick=click;list.append(el)
  const i=rows.length
  el.onpointermove=()=>{if(focus!==i)highlight(i,false)}
  rows.push({el,click,active})
 }
 if(menu==='plane'){
  const matches=lookup(frames,query)
  const suggestion=suggestedExterior(frames,library,query)
  if(suggestion){
   const {frame,variant:v,id}=suggestion
   add('Show '+frame.name,id.type+' unavailable',()=>load(frame,v,suggestion.base,false,id.type,id),false)
  }
  for(const {frame,match} of matches){
   const v=match||nextFinish(frame)
   add(frame.name,match?.op?match.op+' · '+frame.type:frame.type,()=>load(frame,v,false,false,''),frame===current)
  }
 }else{
  const terms=query.split(/\s+/).map(cleanName).filter(Boolean)
  const opts=current.variants.filter(v=>terms.every(t=>v.search.some(s=>s.includes(t))))
  const main=!variant.original&&current.variants.find(v=>v.plain&&!v.original)
  if(!main&&!terms.length)add('Base finish','',()=>{
   closePicker(true)
   // This finish uses the same file. Apply the choice when it arrives.
   if(loading&&canvas.getAttribute('aria-busy')==='true'){
    base=true
    $('airline').textContent='Base finish'
   }else if(!base)switchCoat()
  },base)
  for(const v of opts){
   if(v.plain&&!v.original&&v!==main)continue
   const sub=[v.note,v.op].filter(Boolean).join(' · ')
   add(v.label,sub,()=>{
    if(!loading&&v===main&&air.hasPaint){closePicker(true);if(!base)switchCoat()}
    else if(!loading&&v===variant){closePicker(true);if(base&&(v.op||v.house))switchCoat()}
    else load(current,v)
   },base&&v===main||v===variant&&!base)
  }
 }
 if(!rows.length){
  const p=document.createElement('p');p.textContent='No matches';list.append(p);box.removeAttribute('aria-activedescendant');return
 }
 const active=query?-1:rows.findIndex(r=>r.active)
 highlight(Math.max(0,active));if(active<=0)list.scrollTop=0
}
function picker(which){
 if(!current)return
 const open=menu!==which
 closePicker()
 if(!open)return
 menu=which
 const button=which==='plane'?'choose':'coat'
 $('openRequests').hidden=which!=='plane'
 $('picker').hidden=false
 $(button).setAttribute('aria-expanded','true')
 box.placeholder=which==='plane'?'Aircraft, type code or airline':'Airline or paint scheme'
 box.setAttribute('aria-label',box.placeholder);box.setAttribute('aria-expanded','true')
 box.value='';box.focus({preventScroll:true});updatePicker()
}
box.oninput=updatePicker
box.onkeydown=e=>{
 if(!['ArrowDown','ArrowUp','Enter','Escape'].includes(e.key))return
 e.preventDefault();e.stopPropagation()
 if(e.key==='Escape')closePicker(true)
 else if(e.key==='Enter')rows[focus]?.click()
 else highlight(focus+(e.key==='ArrowDown'?1:-1))
}
document.addEventListener('pointerdown',e=>{
 if(!e.target.closest('#choice,#picker'))closePicker()
 if(!e.target.closest('#dock,#aircraft,#theme,#sound,#copy'))panel(false)
})
$('close').onclick=()=>closePicker(true)
$('choose').onclick=()=>picker('plane')
$('coat').onclick=()=>picker('coat')
$('info').onclick=()=>$('about').showModal()
$('download').onclick=()=>{
 if(!current||loading)return
 closePicker()
 panel(false)
 $('fileType').textContent=current.name+' · '+current.type
 $('fileAvailability').textContent=editableTypes.includes(current.type)
  ? 'This type has editable files. Some variants share a scene.'
  : 'This type has no matching Blender scene in the current library. You can still request the wider collection.'
 $('developerFiles').showModal()
}
for(const [id,button] of [['about','dismiss'],['developerFiles','closeFiles']]){
 const dialog=$(id)
 $(button).onclick=()=>dialog.close()
 dialog.onclick=e=>{
  const b=dialog.getBoundingClientRect()
  if(e.target===dialog&&(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom))dialog.close()
 }
}
$('copy').onclick=async()=>{
 save()
 try{await navigator.clipboard.writeText(location.href);message('View link copied')}
 catch{message('Copy the link in your address bar')}
}
$('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1)
$('home').onclick=()=>chooseView(initialView.a,initialView.e)
$('front').onclick=()=>chooseView(0,0)
$('above').onclick=()=>chooseView(-180,89.95)
$('side').onclick=()=>chooseView(-90,0)
$('in').onclick=()=>{scale(1.27);save()}
$('out').onclick=()=>{scale(1/1.27);save()}
$('paint').onclick=switchCoat
$('theme').onclick=()=>{dark=!dark;theme()}
$('adjust').onclick=()=>panel($('systems').hidden)
for(const part of parts){
 $(part).onclick=()=>command(part,controls.goal[part]?0:1)
 $(part+'Range').oninput=e=>command(part,+e.target.value/100,true)
}
for(const b of document.querySelectorAll('[data-stop]'))b.onclick=()=>command('flaps',controls.detents[b.dataset.stop]||0)
for(const b of document.querySelectorAll('[data-part]'))b.onclick=()=>focusPart(b.dataset.part)
const pointers=new Map()
const distance=()=>{const [a,b]=pointers.values();return a&&b?Math.hypot(a.x-b.x,a.y-b.y):0}
let start,tap,dragged=false,saveTimer
canvas.onpointerdown=e=>{
 if(e.button!==0)return
 tour=null
 canvas.setPointerCapture(e.pointerId)
 pointers.set(e.pointerId,{x:e.clientX,y:e.clientY})
 start={x:e.clientX,y:e.clientY,pan:e.pointerType==='mouse'&&e.shiftKey&&(zoom>1||point)}
 dragged=pointers.size>1
}
canvas.onpointermove=e=>{
 const before=pointers.get(e.pointerId);if(!before||loading)return
 const d=distance(),x=e.clientX,y=e.clientY
 if(Math.hypot(x-start.x,y-start.y)>4)dragged=true
 pointers.set(e.pointerId,{x,y})
 if(pointers.size===1&&dragged){
  if(start.pan){
   const anchor=panAnchor(air,point||wheel.point,x-before.x,y-before.y,innerHeight)
   wheel.time=-Infinity
   if(point)point=anchor
   else wheel.point=anchor
   redraw()
   return
  }
  const [da,de]=orbitDelta(x-before.x,y-before.y,e.pointerType)
  orbit(da*.28,de*.25)
 }
 else if(d>2)scale(Math.max(.75,distance()/d))
}
canvas.onpointercancel=e=>{pointers.delete(e.pointerId);tap=null}
canvas.onlostpointercapture=e=>pointers.delete(e.pointerId)
canvas.onpointerup=e=>{
 if(!pointers.delete(e.pointerId))return
 const t=performance.now()
 if(!dragged&&tap&&t-tap.t<350&&Math.hypot(tap.x-e.clientX,tap.y-e.clientY)<24){inspect(e.clientX,e.clientY);tap=null}
 else tap=!dragged?{x:e.clientX,y:e.clientY,t}:null
 save()
}
canvas.addEventListener('wheel',e=>{
 e.preventDefault()
 scale(Math.exp(-clamp(e.deltaY*(e.deltaMode===1?12:1)*.0016,-.4,.4)),e)
 clearTimeout(saveTimer);saveTimer=setTimeout(save,160)
},{passive:false})
document.addEventListener('keydown',e=>{
 if(e.ctrlKey||e.altKey||e.metaKey||$('about').open||$('developerFiles').open)return
 if(e.key==='Escape'&&menu){closePicker(true);return}
 if(e.key==='Escape'&&!$('systems').hidden){panel(false);$('adjust').focus();return}
 if(e.target.type==='range'&&['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End','PageUp','PageDown'].includes(e.key))return
 if(menu||!current)return
 const key=e.key.toLowerCase()
 if(key==='/'||key==='f')picker('plane')
 else if(key==='l')picker('paint')
 else if(key==='d'&&!e.repeat)$('theme').click()
 else if(loading)return
 else if(key==='p')$('paint').click()
 else if(key==='e'&&!e.repeat)$('spin').click()
 else if(key==='v'&&!e.repeat)$('flaps').click()
 else if(key==='g'&&!e.repeat)$('gear').click()
 else if(['home','escape','0'].includes(key))$('home').click()
 else if(['=','+','-'].includes(key))scale(key==='-'?1/1.2:1.2)
 else if(arrowDelta(key)){const [da,de]=arrowDelta(key);orbit(da*8,de*6)}
 else return
 e.preventDefault();save()
})
function access(){
 for(const el of $('stage').children)el.hidden=!['map','assetAccess'].includes(el.id)
}
async function startUp(){
 if(!hasLibrary)return access()
 const requests=['catalog','detail','kit-names'].map(k=>fetch('/data/'+k+'.json').then(r=>r.json()))
 await yieldToBrowser()
 air=new Aircraft(canvas)
 lighting=new StudioLighting(air);theme()
 shadow=studioShadow(air)
 canvas.addEventListener('webglcontextlost',()=>{
  waitForPicture()
  roomPlan?.filter.dispose();roomPlan?.room.dispose();roomPlan=null
 })
 canvas.addEventListener('webglcontextrestored',()=>{
  shadowGear=shadowFlaps=null
  prepareRoom();preparePicture()
 })
 prepareRoom()
 resize();window.addEventListener('resize',resize)
 const [catalog,detail,kitNames]=await Promise.all(requests)
 library={...catalog,detail}
 frames=hangarIndex(catalog,detail,kitNames).filter(frame=>frame.variants.every(availableModel))
 if(!frames.length)return access()
 const first=fromParams(frames,params)
 const query=params.get('model')||params.get('airframe')||params.get('type')
 const missing=query&&![first.variant.id,first.variant.key,first.frame.type].some(s=>s.toLowerCase()===query.toLowerCase())
 const suggestion=missing?suggestedExterior(frames,library,query):undefined
 const choice=suggestion||first
 const source=suggestion?.id.type||(params.has('for')?requestType(params.get('for')):'')
 await load(choice.frame,choice.variant,choice.base||params.get('base')==='1'||params.get('paint')==='OFF',true,source)
 if(missing&&!suggestion){picker('plane');box.value=query;updatePicker()}
}
if(import.meta.env.DEV)window.hangarQA={get air(){return air},get controls(){return controls},get lighting(){return lighting},sound,get view(){return {angle,elevation,zoom,dark}},redraw}
startUp().catch(err=>{console.error(err);message('Couldn’t open the aircraft library. Check WebGL 2 and reload.',0)})
