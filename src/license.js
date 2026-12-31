import {createIcons,Search} from 'lucide'
import {files,licenseIndex,filterIndex,terms,guide} from './aircraft-licenses.js'

const $=id=>document.getElementById(id)
function el(parent,tag,value,cls){
 const node=document.createElement(tag)
 if(value)node.textContent=value
 if(cls)node.className=cls
 parent.append(node)
 return node
}
function link(parent,value,href,cls){
 const url=new URL(href,location.href)
 if(url.origin!==location.origin&&url.protocol!=='https:')throw Error('Unsupported credit link')
 const a=el(parent,'a',value,cls)
 a.href=url.href
 if(url.origin!==location.origin||/\.(txt|json)$/.test(url.pathname)){
  a.target='_blank'
  a.rel='noopener noreferrer'
 }
 return a
}
function disclosure(parent,cls,code,title,licenses,draw){
 const details=el(parent,'details','',cls)
 const heading=el(details,'summary')
 if(code)el(heading,'span',code,'icao')
 el(heading,'b',title)
 el(heading,'span',licenses,'summary-terms')
 const populate=()=>{
  if(details.open&&details.childElementCount===1)draw(details)
 }
 details.addEventListener('toggle',populate)
 return ()=>{details.open=true;populate()}
}
function row(parent,role,title,href,license){
 const p=el(parent,'p','','origin')
 el(p,'span',role+' · ','role')
 link(p,title,href)
 if(license){
  p.append(' · ')
  link(p,license,terms[license])
 }
}
function record(parent,v){
 const block=el(parent,'div','','record')
 for(const item of v.origins)row(block,item.role,item.name,item.url,item.license)
 for(const p of v.photos){
  const title=p.title?p.author+' · '+p.title.replace(/^File:/,'').replace(/\.(jpe?g|png)$/i,''):p.author
  row(block,'Photo adapted for paint',title,p.page,p.licence)
 }
 for(const note of v.notes)el(block,'p',note,note.startsWith('This listing relies')?'status':'')
 el(block,'p',[v.mesh,v.gear].filter(Boolean).join(' · '),'file')
 const links=el(block,'div','','variant-links')
 const query='?model='+encodeURIComponent(v.id)
 link(links,'Open in Aircraft Lab','/fleet.html'+query)
 link(links,'Credits',v.record)
 link(links,'Build sources',guide)
 link(links,'Permanent link','/license.html'+query)
}
function renderFrame(parent,frame,expand){
 const licenses=[...new Set(frame.variants.flatMap(v=>v.tags))]
 const summary=licenses.filter(k=>k.startsWith('GPL')).sort()
 if(summary.includes('GPLv2')&&summary.includes('GPLv2+'))summary.splice(summary.indexOf('GPLv2+'),1)
 if(frame.variants.some(v=>v.review))summary.push('Check source')
 if(choice==='editable')summary.push('Blender')
 if(choice==='brand')summary.push('3DAir mark')
 if(choice==='photo')summary.push('Photos')
 const open=disclosure(parent,'frame',frame.type,frame.name,summary.join(' · '),details=>{
  const list=el(details,'div','','contents')
  const info=el(list,'p',frame.editable?'Private working files exist for this type. Some variants share a scene.':'There is no matching Blender scene in the private collection.','info')
  info.append(' ')
  link(info,'Access terms','#restricted').onclick=()=>{
   const item=$('restricted').querySelector('details')
   if(item)item.open=true
  }
  for(const v of frame.variants){
   const show=disclosure(list,'variant',null,v.title,v.tags.join(' · '),item=>record(item,v))
   if(frame.variants.length===1)show()
  }
 })
 if(expand)open()
}
const filters=[...document.querySelectorAll('[data-filter]')]
const params=new URLSearchParams(location.search)
let choice=filters.some(b=>b.dataset.filter===params.get('filter'))?params.get('filter'):'all'
let model=params.get('model')||null
const input=$('query')
input.value=model?'':params.get('q')||''
if(model)choice='all'
const hints={
 v2:'Includes GPLv2 and GPLv2 or later. Some files have more than one source.',
 v3:'At least one component uses GPLv3. Check each component before reuse.',
 photo:'Photo credits belong to the artwork used for a particular finish.',
 editable:'185 private Blender scenes cover 104 types. A scene can be shared across finishes or contain a component.',
 brand:'These aircraft wear our name and mark. The exterior keeps its own license.',
 review:'These packages rely on FlightGear’s policy. No package-specific notice was found.'
}
function update(index,replace=true){
 if(replace){
  const next=new URL(location.pathname,location.origin)
  if(choice!=='all')next.searchParams.set('filter',choice)
  if(input.value.trim())next.searchParams.set('q',input.value.trim())
  history.replaceState(null,'',next)
 }
 const matches=filterIndex(index,input.value,choice,model)
 for(const b of filters)b.setAttribute('aria-pressed',String(choice===b.dataset.filter))
 $('hint').textContent=model?'Selected configuration.':hints[choice]||''
 if(choice==='editable'){
  $('hint').append(' ')
  link($('hint'),'Request access','https://tokens4humanity.com/datasets')
 }
 $('context').hidden=!(model||choice!=='all'||input.value)
 $('result').textContent=matches.length?'':model?'This model link is unavailable.':'No aircraft found. Try an airline, model or type code.'
 const list=document.createDocumentFragment()
 for(const f of matches)renderFrame(list,f,matches.length===1)
 $('directory').replaceChildren(list)
}
function setup(index){
 for(const b of filters)b.onclick=()=>{
  choice=b.dataset.filter
  model=null
  update(index)
 }
 input.oninput=()=>{model=null;update(index)}
 $('reset').onclick=e=>{
  e.preventDefault()
  choice='all'
  input.value=''
  model=null
  update(index)
  input.focus()
 }
 update(index,false)
}

// Keep the search on the first screen on narrow devices. Full license text
// remains visible for readers without JavaScript and in desktop layouts.
const compact=matchMedia('(max-width:750px)')
const termsSections=[...document.querySelectorAll('aside>div')].map(section=>{
 const heading=section.querySelector('h2')
 const body=[...section.querySelectorAll('p')]
 const fold=document.createElement('details')
 fold.className='compact-title'
 el(el(fold,'summary'),'b',heading.textContent)
 return {section,heading,body,fold}
})
function adapt(){
 for(const {section,heading,body,fold} of termsSections){
  if(compact.matches){
   section.replaceChildren(fold)
   fold.append(...body)
   fold.open=location.hash==='#'+section.id&&!!section.id
  }else section.replaceChildren(heading,...body)
 }
}
compact.addEventListener('change',adapt)
window.addEventListener('hashchange',()=>{if(location.hash==='#restricted')$('restricted').querySelector('details')?.setAttribute('open','')})
adapt()
createIcons({icons:{Search}})
Promise.all(files.map(async name=>{
 const response=await fetch('/'+name+'.json')
 if(!response.ok)throw Error('Unable to load '+name)
 return response.json()
})).then(data=>setup(licenseIndex(...data))).catch(error=>{
 $('result').textContent='The aircraft credits could not be loaded. '
 link($('result'),'Read the source guide',guide)
 input.disabled=true
 for(const b of filters)b.disabled=true
 console.warn(error.message)
})
