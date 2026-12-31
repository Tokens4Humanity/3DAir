import {createIcons,Search,Copy} from 'lucide'
import {groups} from './evaluation-routes.js'

const el = (parent,tag,text='',className='')=>{
 const item=document.createElement(tag)
 item.textContent=text
 if(className)item.className=className
 parent.append(item)
 return item
}
const notice=document.querySelector('#notice')
let timer
async function copy(link){
 try{
  await navigator.clipboard.writeText(link.href)
  notice.textContent='View link copied'
 }catch{
  notice.textContent='Use the link menu to copy the address'
 }
 clearTimeout(timer)
 timer=setTimeout(()=>{notice.textContent=''},2600)
}
const directory=groups.map(group=>{
 const jump=el(document.querySelector('#categories'),'a',group.title)
 jump.href='#'+group.id
 const section=el(document.querySelector('#examples'),'section')
 section.id=group.id
 el(section,'h2',group.title)
 el(section,'p',group.note)
 const rows=group.rows.map(([title,description,...links])=>{
  const row=el(section,'div','','row')
  const label=el(row,'div')
  el(label,'h3',title)
  el(label,'p',description)
  const actions=el(row,'div','','actions')
  for(const [text,href] of links){
   const pair=el(actions,'div','','pair')
   const a=el(pair,'a',text)
   a.href=href
   a.title=href
   a.setAttribute('aria-label',title+' · '+text+' · '+group.title)
   const button=el(pair,'button')
   button.type='button'
   button.title='Copy link for '+title+' · '+text
   button.setAttribute('aria-label',button.title+' · '+group.title)
   button.onclick=()=>copy(a)
   el(button,'i').dataset.lucide='copy'
  }
  return {row,terms:[group.title,title,description,...links.flat().map(decodeURIComponent)].join(' ').toLowerCase()}
 })
 return {section,jump,rows}
})
createIcons({icons:{Search,Copy}})
const filter=document.querySelector('input')
function search(){
 const words=filter.value.trim().toLowerCase().split(/\s+/)
 let visible=false
 for(const {section,jump,rows} of directory){
  for(const {row,terms} of rows)row.hidden=!words.every(word=>terms.includes(word))
  const match=rows.some(({row})=>!row.hidden)
  jump.hidden=section.hidden=!match
  visible||=match
 }
 document.querySelector('#empty').hidden=visible
 document.querySelector('#categories').hidden=!visible
}
filter.addEventListener('input',search)
window.addEventListener('pageshow',search)
const start=directory.find(({section})=>'#'+section.id===location.hash)
if(start)start.section.scrollIntoView()
