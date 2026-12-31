import {createIcons,Download,Plane,Search} from 'lucide'
import {airlines} from './catalog.js'
import {aircraftName} from './model-options.js'
import {hangarIndex} from './hangar-index.js'
createIcons({icons:{Download,Plane,Search}})
const $=id=>document.getElementById(id)
const group=[...document.querySelectorAll('button[data-view]')]
const empty=$('empty')
const titles={model:'No missing models recorded',paint:'No missing paint recorded',load:'No file errors recorded'}
const descriptions={
 model:'Select an aircraft without an exact match to add its type and the model used in its place.',
 paint:'Aircraft with a matching exterior but no known airline paint scheme will appear here.',
 load:'A model appears here if the selected aircraft file fails to load, even if a replacement opens.'}
const format=new Intl.DateTimeFormat('en',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'})
let view='model',rows=[],visible=[],unavailable=false
let paintIndex
async function availablePaints(){
 const [library,detail]=await Promise.all(['catalog','detail'].map(async name=>{
  const res=await fetch('/data/'+name+'.json')
  if(!res.ok)throw Error('Missing library index')
  return res.json()
 }))
 const available=new Map()
 for(const {type,variants} of hangarIndex(library,detail)){
  for(const v of variants){
   const pair=type+'/'+v.op
   if(!v.op||v.displayOnly||v.historical||v.special||available.has(pair))continue
   available.set(pair,'/fleet.html?'+new URLSearchParams({model:v.id}))
  }
 }
 return available
}
function status(title,message,link=false){
 document.querySelector('table').hidden=true
 empty.hidden=false
 empty.querySelector('h2').textContent=title
 empty.querySelector('p').textContent=message
 empty.querySelector('a').hidden=!link
}
function line(cell,primary,secondary=null,url=null){
 const el=document.createElement(url?'a':'div')
 if(url)el.href=url
 el.textContent=primary
 cell.append(el)
 if(secondary&&secondary!==primary){
  const detail=document.createElement('span')
  detail.textContent=secondary
  cell.append(detail)
 }
}
function draw(){
 if(unavailable){
  $('export').disabled=true
  return status('Request history unavailable','Check that the 3DAir server is running, then reload this page.')
 }
 const query=$('filter').value.trim().toLowerCase()
 const paint=view==='paint'
 visible=rows.filter(v=>(v.kind===view||view==='model'&&v.kind==='unknown')&&
  [v.type,v.name,v.shown,v.alternative,v.brand,v.airline].join(' ').toLowerCase().includes(query))
 $('export').disabled=!visible.length
 $('other').textContent=paint?'Airline':'Shown in 3D'
 $('filter').placeholder=paint?'Aircraft or airline':'Search aircraft'
 $('results').replaceChildren()
 if(!visible.length)return query?status('No matches','Try another model name or type code.'):status(titles[view],descriptions[view],true)
 empty.hidden=true
 document.querySelector('table').hidden=false
 for(const v of visible){
  const row=$('results').insertRow()
  line(row.insertCell(),v.name,v.type==='UNKNOWN'?'Type not reported':v.type)
  if(paint)line(row.insertCell(),v.airline,v.url?v.brand+' · In library':v.brand,v.url)
  else if(v.shown)line(row.insertCell(),v.alternative,v.shown,'/fleet.html?'+new URLSearchParams({type:v.shown,for:v.type,reg:''}))
  else line(row.insertCell(),'No 3D view')
  line(row.insertCell(),v.selections.toLocaleString('en'),v.last)
  row.insertCell().textContent=format.format(new Date(v.last+'T00:00:00Z'))
 }
}
for(const button of group)button.onclick=()=>{
 view=button.dataset.view
 for(const other of group)other.setAttribute('aria-pressed',String(other===button))
 $('filter').value=''
 draw()
}
$('filter').oninput=draw
$('export').onclick=()=>{
 const quote=s=>'"'+String(s).replaceAll('"','""')+'"'
 const records=[['Reason','ICAO type','Aircraft','Airline code','Shown type','Shown aircraft','Selections','First selected UTC','Last selected UTC'],
  ...visible.map(v=>[v.kind,v.type,v.name,v.brand,v.shown,v.alternative,v.selections,v.first,v.last])]
 const content=records.map(list=>list.map(quote).join(',')).join('\r\n')+'\r\n'
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([content],{type:'text/csv;charset=utf-8'}))
 a.download='3DAir-'+view+'-requests.csv'
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
async function refresh(){
 try{
  const response=await fetch('/api/model-requests',{cache:'no-store'})
  if(!response.ok)throw Error()
  const {entries}=await response.json()
  // Keep the original totals, even after a new kit has filled the gap.
  // The history must still open if the current fleet index is unavailable.
  if(entries.some(v=>v.kind==='paint'))paintIndex??=await availablePaints().catch(()=>null)
  rows=entries.map(v=>({...v,name:aircraftName(v.type),alternative:v.shown?aircraftName(v.shown):'',airline:airlines[v.brand]||v.brand,
   url:v.kind==='paint'&&paintIndex?.get(v.type+'/'+v.brand)}))
  unavailable=false
 }catch{
  unavailable=true
 }
 draw()
}
window.addEventListener('pageshow',refresh)
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()})
