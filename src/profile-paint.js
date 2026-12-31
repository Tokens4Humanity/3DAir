import {deltaMark,flag} from './paint.js'
import * as T from 'three'
import {clamp} from './motion.js'
// Paint the measured, unwrapped shell using real station heights. The two
// halves meet at the spine and belly. The tail and cowlings use separate UVs.
const tau=2*Math.PI
function at(rows,x,index=1){
 if(!rows.length)return -100
 if(x<=rows[0][0])return rows[0][index]
 for(let i=1;i<rows.length;i++){
  const a=rows[i-1],b=rows[i]
  if(x<=b[0])return a[index]+(b[index]-a[index])*(x-a[0])/(b[0]-a[0])
 }
 return rows.at(-1)[index]
}
function surface(w,h,fill){
 const canvas=document.createElement('canvas')
 canvas.width=w;canvas.height=h
 const c=canvas.getContext('2d',{alpha:false})
 c.fillStyle='#'+fill;c.fillRect(0,0,w,h)
 return c
}
function texture(c){
 const tex=new T.CanvasTexture(c.canvas)
 tex.colorSpace=T.SRGBColorSpace;tex.flipY=false;tex.anisotropy=16
 return tex
}
function fuselage(spec,rows,boeing=false,reg=''){
 const w=boeing?8192:4096,h=boeing?2048:1024,c=surface(w,h,spec.base)
 const length=rows.at(-1)[0]
 const curves=[]
 for(let i=0;i<=w;i+=2){
  const x=i/w*length
  curves.push([i,x,at(rows,x),Math.max(.0001,at(rows,x,3))])
 }
 // Follow both sides around the pressure vessel, including the UV seam.
 for(const [low,high,color] of spec.bands||[]){
  const edges=curves.map(([i,x,z,r])=>{
   const angle=points=>Math.asin(clamp((at(points,x)-z)/r,-1,1))/tau
   return [i,angle(low),angle(high)]
  })
  for(const [k,s] of [[0,1],[.5,-1],[1,1]]){
   c.fillStyle='#'+color;c.beginPath()
   for(const [i,t] of edges)c.lineTo(i,h*(1-k-s*t))
   for(let j=edges.length-1;j>=0;j--){
    const [i,,t]=edges[j];c.lineTo(i,h*(1-k-s*t))
   }
   c.closePath();c.fill()
  }
 }
 // Narrow circumferential panel lines sit above the exterior coat.
 c.fillStyle='rgba(70,80,87,.13)'
 for(let x=1.5;x<length-1.6;x+=1.36)c.fillRect(x*w/length,0,.7,h)
 if(boeing)boeingMarkings(c,w,h,length,spec,reg)
 return texture(c)
}
function boeingMarkings(c,w,h,length,spec,reg){
 const unit=w/length
 const half=2*Math.PI*1.784
 const coord=z=>Math.asin((z-3.012)/1.784)*1.784
 for(const sign of [-1,1]){
  const base=sign<0?.5:1
  // The text runs forward on the port side, aft to forward on starboard.
  const lay=(x,z)=>{c.save();c.translate(x*unit,h*(base-sign*coord(z)/half));c.scale(-sign*unit,sign*h/half)}
  if(spec.fin){
   lay(sign<0?5.39:10.01,4.332)
   deltaMark(c,0,0,4.53)
   c.restore()
  }
  if(canMark(reg)){
   lay(sign<0?21.172:22.98,4.089)
   c.scale(.065,.065);flag(c,0,0)
   c.fillStyle='#192e50';c.font='bold 4.65px Arial';c.fillText(reg,9.37,4.49,21.02)
   c.restore()
  }
  for(const x of [4.326,17.386,18.42]){
   lay(x,3.98)
   c.fillStyle='#c92235';c.fillRect(-.101,0,.203,.024)
   c.fillStyle='#435469'
   for(let j=0;j<3;j++)c.fillRect(-.091,.036+.014*j,.18,.007)
   c.restore()
  }
 }
}
function fin(spec,boeing=false){
 const c=surface(2048,1024,spec.fin||spec.base)
 if(boeing&&spec.fin){
  for(const u of [0,1024]){
   c.save();c.translate(u,0)
   for(const [color,path] of [
    ['#e3143d','M328 -10 L879 -10 L973 300 L555 670 L143 678Z'],
    ['#bb1234','M247 312 L632 573 L504 763 L96 745Z'],
    ['#9e112d','M426 742 L950 247 L1000 384 L693 702Z'],
    ['#0e274d','M0 687 L690 565 L888 310 L957 338 L759 742 L0 892Z'],
    ['#8c102e','M211 706 L670 605 L781 743 L672 695 L562 651Z']
   ]){c.fillStyle=color;c.fill(new Path2D(path))}
   c.lineWidth=1.5;c.strokeStyle='#191d495e'
   c.beginPath();c.moveTo(629,992);c.lineTo(930,-15);c.stroke()
   c.restore()
  }
 }
 for(const [color,y0,y1,rise] of spec.finBands||[]){
  for(let offset of [0,1024]){
   c.fillStyle='#'+color;c.beginPath()
   c.moveTo(offset,1024*(1-y0))
   c.lineTo(offset+1024,1024*(1-y0-rise))
   c.lineTo(offset+1024,1024*(1-y1-rise))
   c.lineTo(offset,1024*(1-y1))
   c.closePath();c.fill()
  }
 }
 return texture(c)
}
export const canMark=reg=>typeof reg==='string'&&/^(?:N[1-9]\d{0,4}[A-Z]{0,2}|[A-Z0-9]{1,2}-[A-Z0-9]{2,5})$/.test(reg)&&reg.length<=8
function cowling(spec,reg){
 const w=2048,h=2048,c=surface(w,h,spec.base)
 if(canMark(reg)){
  c.fillStyle='#262e3e';c.font='600 108px Arial'
  c.textAlign='center';c.textBaseline='middle'
  // The starboard surface crosses the top and bottom texture edges.
  for(const [y,flip] of [[h/2,1],[h,-1],[0,-1]]){
   c.save();c.translate(w*.52,y);c.scale(flip*1.78,-flip*.95)
   c.fillText(reg,0,4,698)
   c.restore()
  }
 }
 return texture(c)
}
export function profileFinish(rig,scheme,reg){
 const boeing=rig.meta.airframe==='b712'
 const spec=rig.meta.coats[scheme]||{base:'edf1f4'}
 const maps={},zones={belly:boeing&&scheme?'10294f':spec.base,white:spec.base,tip:spec.winglet||spec.base,wing:spec.wing||'c9cdd3'}
 const unique={}
 let lettering=false
 for(const m of rig.materials){
  const p=m.userData,zone=p.zone
  if(!zone)continue
  if(!unique[zone]){
   if(zone==='body')maps.body=fuselage(spec,rig.meta.profile,boeing,reg)
   if(zone==='fin')maps.fin=fin(spec,boeing)
   if(zone==='engine'){
    if(boeing)zones.engine=spec.fin||spec.base
    else maps.engine=cowling(spec,reg)
    lettering=canMark(reg)
   }
   unique[zone]=true
  }
  p.stock=m.map;p.original=maps[zone]||null
  p.blankColor=m.color.clone()
  p.pigment=new T.Color('#'+(zones[zone]||'ffffff'))
 }
 return lettering
}
