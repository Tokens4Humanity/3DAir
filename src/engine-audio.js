import {createElement,Volume1,Volume2,VolumeX} from 'lucide'
import {ListeningPoint,mixSnapshot,powerplant} from './engine-mix.js'
import {clamp} from './motion.js'

const preference='3dair.sound'
const mixLevel=pct=>.9*(pct/100)**1.48

// A loop per emitter and per source layer. Different starting phases keep a
// pair of engines from collapsing to mono. No restarts as the camera moves.
export class EngineVoices{
 constructor(ctx,buffers,initial,destination=ctx.destination){
  this.ctx=ctx
  this.master=ctx.createGain()
  this.master.gain.value=0
  // Unity through normal listening levels, soft ceiling for maximum volume
  // during extreme close-ups. Avoid automatic makeup gain on a quiet mix.
  const ceiling=ctx.createWaveShaper()
  ceiling.curve=Float32Array.from({length:4097},(_,i)=>{
   const x=i/2048-1
   return Math.abs(x)<.68?x:Math.sign(x)*(.68+.3*Math.tanh((Math.abs(x)-.68)/.3))
  })
  this.master.connect(ceiling).connect(destination)
  const count={}
  this.voices=initial.map(({layer,cutoff,pan,pitch,gain})=>{
   const player=ctx.createBufferSource(),filter=ctx.createBiquadFilter()
   const level=ctx.createGain(),stereo=ctx.createStereoPanner()
   player.buffer=buffers[layer]
   player.loop=true
   player.playbackRate.value=pitch
   filter.type='lowpass';filter.frequency.value=cutoff;filter.Q.value=-3
   level.gain.value=gain;stereo.pan.value=pan
   player.connect(filter).connect(level).connect(stereo).connect(this.master)
   const phase=((count[layer]||0)*.381966+.076)%1
   count[layer]=(count[layer]||0)+1
   player.start(ctx.currentTime,phase*player.buffer.duration)
   return {player,filter,level,stereo}
  })
  this.previous=initial
  this.volume=0
 }
 mix(next,volume,time=this.ctx.currentTime){
  for(let i=0;i<next.length;i++){
   const {player,filter,level,stereo}=this.voices[i],old=this.previous[i],v=next[i]
   if(v.cutoff!==old.cutoff)filter.frequency.setTargetAtTime(v.cutoff,time,.11)
   if(v.gain!==old.gain)level.gain.setTargetAtTime(v.gain,time,.085)
   if(v.pan!==old.pan)stereo.pan.setTargetAtTime(v.pan,time,.065)
   if(v.pitch!==old.pitch)player.playbackRate.setTargetAtTime(v.pitch,time,.11)
  }
  this.previous=next
  if(volume!==this.volume){
   this.master.gain.setTargetAtTime(mixLevel(volume),time,.105)
   this.volume=volume
  }
 }
 stop(time=this.ctx.currentTime){
  this.master.gain.setTargetAtTime(0,time,.033)
  for(const {player} of this.voices)player.stop(time+.23)
 }
}

function readPreference(){
 try{
  const {volume,muted}=JSON.parse(localStorage.getItem(preference))
  if(Number.isFinite(volume)&&volume>0&&volume<=100)return {volume,muted:!!muted}
 }catch{}
 return {volume:38,muted:false}
}

// Both viewers use this adapter. Fetch/decode only the layers in use, after
// a gesture. A visit to the map or a parked aircraft needn't initialise audio.
export class EngineAudio{
 listener=new ListeningPoint()
 buffers=new Map()
 volume=38
 level=0
 constructor(studio=false){
  this.studio=studio
  this.button=document.getElementById('sound')
  this.slider=document.getElementById('engineVolume')
  this.supported=!!window.AudioContext
  this.button.disabled=this.slider.disabled=!this.supported
  Object.assign(this,readPreference())
  this.button.onclick=()=>this.toggle()
  this.slider.oninput=()=>{
   const value=+this.slider.value
   this.muted=!value
   if(value)this.volume=value
   this.save()
   this.prime()
  }
  const gesture=e=>{
   if(e.isTrusted)this.gestureSeen=true
   if(!this.model||this.studio&&!this.level||e.target.closest?.('#sound,#engineVolume'))return
   if(!this.ctx||this.ctx.state!=='running')this.prime()
  }
  document.addEventListener('pointerdown',gesture,{capture:true})
  document.addEventListener('pointerup',gesture,{capture:true})
  document.addEventListener('keydown',e=>{
   if(e.isTrusted)this.gestureSeen=true
   if(e.metaKey||e.altKey||e.ctrlKey||e.target.closest?.('input,textarea,select,dialog,[contenteditable=true]'))return
   if(e.key.toLowerCase()==='m'&&this.model){
    e.preventDefault()
    if(!e.repeat)this.toggle()
   }else gesture(e)
  })
  document.addEventListener('visibilitychange',()=>this.sync())
  window.addEventListener('pagehide',()=>{this.away=true;this.sync()})
  window.addEventListener('pageshow',()=>{this.away=false;this.sync()})
  window.addEventListener('storage',e=>{
   if(e.key!==preference)return
   Object.assign(this,readPreference());this.sync()
  })
  this.ui()
 }
 get locked(){return !!this.model&&(!this.studio||!!this.level)&&!this.muted&&(!this.ctx||this.ctx.state!=='running')}
 ui(){
  const off=this.muted||this.locked||!this.supported||this.failed
  const label=!this.supported?'Audio unavailable':this.failed?'Retry sound':this.locked?'Enable sound':this.muted?'Unmute sound':'Mute sound'
  this.button.title=label+' (M)'
  this.button.setAttribute('aria-label',label)
  this.button.replaceChildren(createElement(off?VolumeX:this.volume<=25?Volume1:Volume2))
  this.slider.value=this.muted?0:this.volume
  this.slider.setAttribute('aria-valuetext',this.slider.value+'%')
 }
 save(){
  try{localStorage.setItem(preference,JSON.stringify({volume:this.volume,muted:this.muted}))}catch{}
  this.sync()
 }
 toggle(){
  if(!this.supported)return
  this.muted=!this.muted&&!this.locked&&!this.failed
  this.save()
  this.prime()
 }
 prime(){
  if(!this.supported||this.muted||document.hidden)return
  if(!this.ctx&&!this.gestureSeen)return
  this.failed=false
  try{
   if(!this.ctx){
    this.ctx=new AudioContext({latencyHint:'interactive'})
    this.ctx.onstatechange=()=>this.sync()
   }
   if(this.ctx.state!=='running')this.ctx.resume().catch(()=>this.error())
   this.sync()
  }catch{this.error()}
 }
 error(){
  this.failed=true;this.stop();this.ui()
 }
 attach(air,id){
  this.detach()
  this.air=air;this.model=powerplant(air,id)
  this.ui()
 }
 detach(){
  this.stop()
  this.model=this.air=null;this.level=0
 }
 async sample(name){
  if(!this.buffers.has(name)){
   const buffer=fetch('/sound/'+name+'.wav').then(r=>{
    if(!r.ok)throw Error('Missing engine sound')
    return r.arrayBuffer()
   }).then(data=>this.ctx.decodeAudioData(data))
   this.buffers.set(name,buffer)
   buffer.catch(()=>this.buffers.delete(name))
  }
  return this.buffers.get(name)
 }
 stop(){
  this.pending=null
  if(this.graph){this.graph.stop();this.graph=null}
  if(!this.ctx||this.idle)return
  this.idle=setTimeout(()=>{
   this.idle=null
   if(!this.graph&&!this.pending&&this.ctx.state==='running')this.ctx.suspend().catch(()=>{})
  },550)
 }
 async start(){
  const model=this.model
  const task=this.pending={}
  const layers=this.studio?model.layers:[...model.layers,'air']
  try{
   const ready=await Promise.all(layers.map(async name=>[name,await this.sample(name)]))
   if(this.pending!==task)return
   this.graph=new EngineVoices(this.ctx,Object.fromEntries(ready),this.snapshot())
   this.pending=null
   this.mix()
  }catch{
   if(this.pending===task)this.error()
  }
 }
 sync(){
  const play=this.supported&&this.ctx&&this.level&&this.model&&!document.hidden&&!this.away&&!this.muted&&!this.failed
  if(!play)this.stop()
  else{
   clearTimeout(this.idle);this.idle=null
   if(this.ctx.state==='suspended')this.ctx.resume().catch(()=>this.error())
   if(this.ctx.state==='running'){
    if(this.graph)this.mix()
    else if(!this.pending)this.start()
   }
  }
  this.ui()
 }
 snapshot(){
  const {ear,right,center}=this.listener.measure(this.air)
  return mixSnapshot(this.model,ear,right,this.aim||center,this.radius,this.power,this.rpm,this.studio)
 }
 mix(){this.graph.mix(this.snapshot(),this.volume*this.level)}
 update({aim,radius=1,power=1,rpm=1,level=1}){
  if(!this.model)return
  this.aim=aim;this.radius=radius;this.power=power;this.rpm=rpm
  const on=!!this.level
  this.level=rpm>0?clamp(level,0,1):0
  if(on!==!!this.level)this.sync()
  else if(this.graph)this.mix()
 }
}
