// Arrow navigation and search focus are shared with the Aircraft Lab picker.
export function pickerKey(event,move,choose,cancel){
 if(event.isComposing||!['ArrowDown','ArrowUp','Enter','Escape'].includes(event.key))return
 event.preventDefault();event.stopPropagation()
 if(event.key==='Escape')cancel()
 else if(event.key==='Enter')choose()
 else move(event.key==='ArrowDown'?1:-1)
}

let active
export function closeSelect(){active?.close()}

export class Select{
 constructor(button,label,values,change){
  this.button=button
  this.label=label
  this.change=change
  button.classList.add('select-button')
  button.setAttribute('aria-haspopup','listbox')
  button.setAttribute('aria-expanded','false')
  button.setAttribute('aria-controls',button.id+'-list')
  button.onclick=()=>active===this?this.close(true):this.open()
  button.onkeydown=e=>{
   if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();this.open()}
  }
  this.setOptions(values)
 }
 setOptions(values,value=this.button.value){
  this.values=values
  this.set(value)
 }
 set(value){
  const [key,title]=this.values.find(([key])=>key===value)??this.values[0]
  this.button.value=key
  this.button.querySelector('span').textContent=title
  this.button.setAttribute('aria-label',this.label+', '+title)
 }
 open(){
  closeSelect()
  active=this
  const {button,label}=this
  const panel=this.panel=document.createElement('div')
  panel.className='glass select-panel'
  const box=this.box=document.createElement('input')
  box.type='search';box.placeholder='Search '+label.toLowerCase()
  box.setAttribute('aria-label',box.placeholder)
  box.autocomplete='off';box.spellcheck=false
  box.role='combobox'
  box.setAttribute('aria-autocomplete','list')
  box.setAttribute('aria-expanded','true')
  box.setAttribute('aria-controls',button.id+'-list')
  const list=this.list=document.createElement('div')
  list.id=button.id+'-list';list.role='listbox'
  list.setAttribute('aria-label',label)
  panel.append(box,list)
  document.getElementById('viewer').append(panel)
  button.setAttribute('aria-expanded','true')
  box.oninput=()=>this.filter()
  box.onkeydown=e=>{
   if(e.key==='Tab'){this.close(true);return}
   e.stopPropagation()
   pickerKey(e,step=>this.highlight(this.cursor+step),()=>list.children[this.cursor]?.click(),()=>this.close(true))
  }
  list.onpointerdown=e=>{if(e.pointerType==='mouse')e.preventDefault()}
  list.onclick=e=>{
   const option=e.target.closest('[role=option]')
   if(!option)return
   const value=option.dataset.value,previous=button.value
   this.close(true)
   this.set(value)
   if(previous!==value)this.change(value)
  }
  this.filter()
  box.focus({preventScroll:true})
  const controller=this.controller=new AbortController(),signal=controller.signal
  const outside=e=>{if(!panel.contains(e.target)&&!button.contains(e.target))this.close()}
  document.addEventListener('pointerdown',outside,{signal,capture:true})
  document.addEventListener('focusin',outside,{signal})
  window.addEventListener('resize',()=>this.close(true),{signal})
  button.closest('.drop')?.addEventListener('scroll',()=>this.close(),{signal})
 }
 close(restore=false){
  if(this!==active)return
  active=null
  this.controller?.abort()
  this.panel.remove()
  this.button.setAttribute('aria-expanded','false')
  if(restore)this.button.focus({preventScroll:true})
 }
 filter(){
  const {box,list,panel,button}=this
  list.replaceChildren()
  const terms=box.value.trim().toLowerCase().split(/\s+/)
  let current=0
  for(const [key,title] of this.values){
   if(!terms.every(q=>(key+' '+title).toLowerCase().includes(q)))continue
   const item=document.createElement('button'),i=list.children.length
   item.type='button';item.role='option';item.tabIndex=-1
   item.id=list.id+'-'+i
   item.dataset.value=key
   item.textContent=title
   item.setAttribute('aria-selected',String(key===button.value))
   if(key===button.value)current=i
   item.onpointermove=()=>this.highlight(i,false)
   list.append(item)
  }
  if(!list.children.length){
   const empty=document.createElement('p')
   empty.role='status';empty.textContent='No matches'
   list.append(empty)
   this.cursor=-1;box.removeAttribute('aria-activedescendant')
  }else this.highlight(current)
  // Portalling into the viewer keeps menus clear of the scrollable Layers panel.
  const rect=button.getBoundingClientRect()
  const layer=button.closest('#sceneSettings')?.getBoundingClientRect()
  if(layer&&layer.left>panel.offsetWidth+20){
   panel.style.left=layer.left-panel.offsetWidth-8+'px'
   panel.style.top=Math.max(8,Math.min(rect.top,innerHeight-panel.offsetHeight-8))+'px'
   return
  }
  const toolbar=button.closest('#displayControls')?.getBoundingClientRect()??rect
  const above=toolbar.top-16,below=innerHeight-toolbar.bottom-16
  const up=below<panel.scrollHeight&&above>below
  panel.style.maxHeight=Math.max(100,up?above:below)+'px'
  panel.style.left=Math.max(8,Math.min(innerWidth-panel.offsetWidth-8,rect.right-panel.offsetWidth))+'px'
  panel.style.top=Math.max(8,up?toolbar.top-panel.offsetHeight-8:toolbar.bottom+8)+'px'
 }
 highlight(index,scroll=true){
  const {box,list}=this
  if(!list.firstElementChild?.matches('[role=option]'))return
  const n=list.children.length
  this.cursor=(index+n)%n
  const item=list.children[this.cursor]
  for(const el of list.children)el.classList.toggle('active',el===item)
  box.setAttribute('aria-activedescendant',item.id)
  if(scroll)item.scrollIntoView({block:'nearest'})
 }
}
