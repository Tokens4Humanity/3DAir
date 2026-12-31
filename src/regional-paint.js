import {flag} from './paint.js'
import {canMark} from './profile-paint.js'

// Local vector layers are expressed in atlas coordinates. Each side is
// lettered separately so a mirrored UV island never flips the text.
function lettering(ctx,text,x,y,height,width,color='#26394a',weight=500){
 ctx.save();ctx.translate(x,y)
 ctx.fillStyle=color;ctx.font=weight+' 100px Arial'
 ctx.textBaseline='middle'
 ctx.scale(width/ctx.measureText(text).width,height/74)
 ctx.fillText(text,0,4)
 ctx.restore()
}
function registration(c,reg,x,y,w,flip=false){
 if(!canMark(reg))return
 c.save();c.translate(x,y);c.scale(w/35,w/35)
 if(reg.startsWith('N')){
  flag(c,flip?27.2:0,-2.14)
  lettering(c,reg,flip?0:9,0,4.76,25.39,'#1b2b42',600)
 }else lettering(c,reg,0,0,5.17,34.5,'#1b2b42',600)
 c.restore()
}
function hatch(c,x,y,w,h){
 c.strokeStyle='#495b65';c.lineWidth=.32;c.beginPath();c.roundRect(x,y,w,h,w*.14);c.stroke()
 c.fillStyle='#84909c';c.fillRect(x+.21*w,y+h*.54,w*.21,.48)
 c.fillStyle='#acb6c1';c.fillRect(x+.49,y+h-.91,w-.98,.66)
 c.fillStyle='#c13b34';c.fillRect(x+w*.32,y-.92,w*.36,.47)
}
function stripes(c,x,y,w,h,s=1){
 c.save();c.translate(x,y);c.scale(w*s/100,h/100)
 const colors=['#174f91','#174378','#277ab5','#197aac','#1e67a3','#2269a2','#185191','#164786','#164786','#0e3770','#204e89','#223753']
 const rings=['#922034','#bb162a','#dc222d','#f24852','#d31028','#bc1929','#e1333f','#c5192b','#bb1527','#df2c38','#e8343f','#ac1326']
 // Light and dark bars taper at the joint with the tail cone.
 const gradient=c.createLinearGradient(36,4,66,99)
 gradient.addColorStop(0,'#f1f5f6');gradient.addColorStop(1,'#d7e0e5')
 c.fillStyle=gradient;c.fillRect(-6,-3,113,107)
 for(let i=0;i<12;i++){
  const y=i*8.15+1,mid=62-y*.302
  c.fillStyle=colors[i];c.fillRect(-4,y,mid+4,5.92)
  c.fillStyle=rings[i];c.fillRect(mid+1,y,104-mid,7.48)
  if(i===2||i===6||i===10){c.fillStyle='#e7e9eb';c.fillRect(mid+1,y,104-mid,6)}
  c.fillStyle='#e8f0f3';c.beginPath()
  c.moveTo(mid-3,y);c.lineTo(mid+2,y);c.lineTo(mid-.25,y+7.86);c.lineTo(mid-5.3,y+7.86);c.fill()
 }
 c.restore()
}
function unitedFin(c,x,y,w,h,s=1){
 c.save();c.translate(x,y);c.scale(w*s/100,h/100)
 c.fillStyle='#092b76';c.fillRect(-2,-3,108,108)
 c.beginPath();c.ellipse(83,101,66,79,-.425,0,Math.PI*2);c.clip();c.lineWidth=2.36
 c.strokeStyle='#49b7eb'
 for(let i=0;i<10;i++){
  c.beginPath();c.moveTo(94,16);c.bezierCurveTo(58+i*4.44,42,-25+i*14.64,70,2+i*11.45,118);c.stroke()
 }
 for(let i=0;i<7;i++){
  c.beginPath();c.moveTo(5,139-i*13);c.bezierCurveTo(59,130-i*13.8,94,101-i*14.5,124,39-i*7.9);c.stroke()
 }
 c.restore()
}
function erj(c,reg){
 c.fillStyle='#d5dce1';c.fillRect(0,0,690,240)
 c.fillStyle='#dce2e6';c.fillRect(0,638,378,52)
 for(const [x,y] of [[169,80],[486,195]])hatch(c,x-7,y-14,13.8,34.2)
 stripes(c,572,2,114,74)
 stripes(c,112,117,112,74,-1)
 lettering(c,'American Eagle',184,71.5,9.3,112)
 lettering(c,'American Eagle',343,185,9.3,112)
 registration(c,reg,428,71,42);registration(c,reg,211,185,42,true)
 for(const [x,y] of [[519,94],[136,210]]){
  c.strokeStyle='#64747e';c.lineWidth=.41
  c.beginPath();c.roundRect(x,y-8,20,20,1.8);c.stroke()
 }
}
function crj(c,reg,aa){
 const body=aa?'#d9e0e4':'#f9fafb',accent=aa?'#bdc9ce':'#113b8c'
 c.fillStyle=body;c.fillRect(0,0,436,166)
 c.fillStyle=aa?'#d2dbe1':accent;c.fillRect(323.9,165,106,76);c.fillRect(323.9,246,106,76)
 c.fill(new Path2D('M2 268 L48 268 Q64 273 75 303 L109 344 L48 341Z M2 431 L49 359 L106 350 L54 424 Q51 432 40 432 Z'))
 for(let i of [0,1]){
  const y=55+80*i
  c.fillStyle=aa?'#c5cfd4':'#c3cdd5'
  c.fillRect(0,y+11,436,19)
  if(!aa){c.fillStyle='#193b88';c.fillRect(0,y+10,436,.96)}
  const base=i?365:75
  hatch(c,base-9,y-9,11.3,21)
  hatch(c,209,y-4,6.6,8.5)
  const x=i?254:82
  if(aa)lettering(c,'American Eagle',x,y-6.4,5.59,83)
  else{
   lettering(c,'UNITED',x,y-6.4,5.43,46,'#072d80',800)
   lettering(c,'EXPRESS',x+50,y-6.4,4.67,34,'#163785',400)
  }
  registration(c,reg,i?147:261,y-5.8,25,!!i)
 }
 const tail=aa?stripes:unitedFin
 c.save()
 c.beginPath()
 c.moveTo(338,44);c.lineTo(379,1);c.lineTo(436,1);c.lineTo(436,44)
 c.closePath();c.clip()
 tail(c,339,1,96,45)
 c.restore()
 tail(c,97,82,95,45,-1)
}
function jet(c,reg,aa){
 const body=aa?'#d9e0e5':'#f9fafa'
 // The long-wing donor bitmap carries its title across the forward
 // door of the shorter cabin. Copy from an unlettered strip of the same paint.
 const xscale=c.canvas.width/436,yscale=c.canvas.height/218
 for(const [x,y,to] of [[254,83.5,228],[92,168.3,129]]){
  c.drawImage(c.canvas,215*xscale,y*yscale,2*xscale,6.45*yscale,x,y,93,6.45)
  if(aa)lettering(c,'American Eagle',to,y+2.84,4.87,79)
  else{
   lettering(c,'UNITED',to,y+2.84,4.67,43,'#0b2f80',800)
   lettering(c,'EXPRESS',to+47,y+2.84,3.98,33,'#193b86')
  }
 }
 for(const [x,y] of [[116,84],[316,170]])hatch(c,x-4,y-2,9,24)
 for(const [x,y] of [[316,84],[116,170]])hatch(c,x-4,y-2,9,24)
 // Registration behind the windows, above the wing root.
 for(const [l,y,s] of [[120,86,true],[279,171,false]]){
  c.fillStyle=body;c.fillRect(l,y-2,34,4)
  registration(c,reg,l+3,y,26,s)
 }
}
export function regionalKit(c,selector,reg){
 c.save()
 if(selector.startsWith('e75l/')){
  c.scale(c.canvas.width/436,c.canvas.height/218)
  jet(c,reg,selector==='e75l/american')
 }else{
  c.scale(c.canvas.width/395,c.canvas.height/395)
  const aa=selector.includes('-aal-')
  const base=aa?'#d9e0e2':'#f9fafa'
  // The CRJ900 forward door sits inside the donor's title strip.
  for(const [x,y,to] of [[37,41,71],[273,111,250]]){
   c.fillStyle=base;c.fillRect(x,y-4.9,85,10)
   if(aa)lettering(c,'American Eagle',to,y,5.08,72)
   else{
    lettering(c,'UNITED',to,y,4.95,39,'#0b2f80',800)
    lettering(c,'EXPRESS',to+43,y,4.17,30,'#193b86')
   }
  }
  for(const [x,y,s] of [[232,42,false],[131,112,true]]){
   c.fillStyle=base;c.fillRect(x-2,y-2,33,4)
   registration(c,reg,x,y,27.7,s)
  }
  for(const x of [61,274]){
   hatch(c,x-5,38,10,21)
   hatch(c,395-x-5,108,10,21)
  }
 }
 c.restore()
}
export function regionalCoat(source,key,brand,reg){
 const spec=key==='e145'&&brand==='AAL'?[690,690,erj]:
  key==='crj700'&&['AAL','UAL'].includes(brand)?[436,436,crj]:
  (key==='e170'&&['AAL','UAL'].includes(brand)||key==='e175'&&brand==='AAL')?[436,218,jet]:null
 if(!spec)return null
 const [w,h,draw]=spec
 const canvas=document.createElement('canvas')
 canvas.width=4096;canvas.height=source.height===4096?4096:Math.round(4096*h/w)
 const c=canvas.getContext('2d',{alpha:false})
 c.scale(canvas.width/w,canvas.height/h)
 c.drawImage(source,0,0,w,h)
 draw(c,reg,brand==='AAL')
 return canvas
}
