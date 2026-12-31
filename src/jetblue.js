import {flag} from './paint.js'

// The A320 uses a 1024-unit UV grid. This part of the donated Prism
// sheet was projected from an A321. Its two extra full-size doors, number
// and black patches must be replaced as a unit, including on an unknown tail.
const navy='#092d63'
function lettering(c,text,x,y,w,h,color,weight=500){
 c.save()
 c.fillStyle=color;c.font=weight+' 100px Arial'
 c.textAlign='center';c.textBaseline='alphabetic'
 c.translate(x,y);c.scale(w/c.measureText(text).width,h/72)
 c.fillText(text,0,0)
 c.restore()
}
function door(c,x,exit){
 const y=exit?110:94,w=exit?15.6:25,h=exit?36.4:63
 c.save();c.translate(x-w/2,y)
 c.lineJoin='round'
 c.beginPath();c.roundRect(0,0,w,h,exit?3:3.7)
 c.strokeStyle='#43515d';c.lineWidth=exit?1.05:1.2;c.stroke()
 c.beginPath();c.roundRect(.93,1,w-1.86,h-2,exit?2:2.7)
 c.strokeStyle='#b8c0c6';c.lineWidth=.36;c.stroke()
 c.fillStyle='#be1c25';c.fillRect(w/2-2,3,4,1.8)
 c.fillStyle='#6d7479';c.fillRect(w/2-2,5.9,4,.55)
 c.fillStyle='#67747c';c.fillRect(w/2-2,h-7,4,1)
 if(!exit){
  const pos=x===137?19:6
  c.fillStyle='#26333d';c.beginPath();c.ellipse(pos,30,2.1,2.7,0,0,Math.PI*2);c.fill()
  c.beginPath();c.roundRect(w/2-1.35,27.7,2.7,9,1)
  c.strokeStyle='#687782';c.lineWidth=.6;c.stroke()
  c.fillStyle='#b52c25';c.fillRect(w/2-1,36,2,1.15)
  c.fillStyle='#88929c'
  for(let i=0;i<5;i++)c.fillRect(x===137?3:16,29+i*1.3,5.5,.4)
  c.fillStyle='#59656c';c.fillRect(-2.2,h-1,w+4.4,1.9)
  c.fillStyle='#c1ccd1';c.fillRect(-1.6,h-1,w+3.2,.7)
 }
 c.restore()
}
function side(c,starboard,reg){
 c.save()
 c.translate(0,starboard?174:0)
 c.save()
 if(starboard){c.translate(1024,0);c.scale(-1,1)}
 // The two flanks have separate UV islands. Only mirror hardware, never text.
 c.fillStyle='#0a2958'
 c.fill(new Path2D('M0 190H810L780 208Q675 217 570 215L511 225H394L340 215L100 215Q40 208 0 190Z'))
 c.fillStyle='#80b7dc';c.fillRect(20,189.5,774,.8)
 for(const x of [137,795])door(c,x,false)
 for(const x of [389,411])door(c,x,true)
 if(starboard){
  for(const [x,w] of [[225,57],[606,55],[693,34]]){
   c.beginPath();c.roundRect(x,154,w,32,3.8)
   c.strokeStyle='#b4bcc2';c.lineWidth=.54;c.stroke()
   c.fillStyle='#7d8891';c.fillRect(x+w/2-2,159,4,1)
  }
 }
 c.restore()
 lettering(c,'jetBlue',starboard?762:262,142,181,45,navy,500)
 lettering(c,'AIRBUS A320',starboard?309:715,150,48,5.6,'#364552',600)
 if(reg){
  lettering(c,reg,starboard?298:726,113.8,43,10.7,'#162a42')
  c.save();c.translate(starboard?325:682,103);c.scale(2.2,2.2);flag(c,0,0);c.restore()
 }
 c.restore()
}
function engine(c,starboard){
 c.save()
 if(starboard){c.translate(1024,0);c.scale(-1,1)}
 const paint=c.createLinearGradient(0,401,0,509)
 for(const [pos,color] of [[0,'#07214a'],[.42,'#0e3975'],[.8,'#072750'],[1,'#081c40']])paint.addColorStop(pos,color)
 c.fillStyle=paint
 c.fill(new Path2D('M19 399H222V511H23Z'))
 const metal=c.createLinearGradient(0,400,0,511)
 for(const [pos,color] of [[0,'#9b9ba0'],[.34,'#f4f4f4'],[.66,'#abafb7'],[1,'#5d616c']])metal.addColorStop(pos,color)
 c.fillStyle=metal;c.fill(new Path2D('M9 399H20L28 511H12Z'))
 c.strokeStyle='rgba(2,17,37,.55)';c.lineWidth=.7
 for(const x of [41,169,200]){
  c.beginPath();c.moveTo(x,400);c.lineTo(x+3,511);c.stroke()
 }
 c.restore()
 lettering(c,'jetblue.com',starboard?906:118,454,103,15,'#fcfdff',500)
}
// Approximate the asymmetric waves on N708JB in fin UV space. Keep the
// stock Prism artwork on other registrations. The wing and tailplane
// coordinates share the same texture, so clip to the fin outline.
function wave(c,port){
 c.save()
 if(port){c.translate(1024,0);c.scale(-1,1)}
 c.clip(new Path2D('M97 771H191L351 939Q396 986 464 987V1021H162Z'))
 c.fillStyle='#173972';c.fillRect(94,765,375,260)
 const fill=(color,d)=>{c.fillStyle=color;c.fill(new Path2D(d))}
 fill('#285bb2','M85 766H302L385 948C244 972 262 839 82 862Z')
 fill('#4da9db','M114 767H167C204 781 200 838 292 828L333 883C210 909 198 773 114 808Z')
 fill('#75c8ea','M128 774C198 752 177 868 291 834L308 848C196 880 192 771 128 781Z')
 fill('#0e2656','M100 878C163 838 228 858 241 937S312 952 379 942L463 1015H110Z')
 fill('#2462b2','M125 937C225 907 178 999 252 978S306 909 435 985L466 1031H125Z')
 fill('#3e95d8','M131 957C202 1005 202 940 304 964S365 991 455 1002L456 1029H137Z')
 fill('#79ceee','M196 1021Q254 922 332 992T444 1013L447 1025Q403 1051 331 1006T209 1020Z')
 fill('#eb7a31','M209 1000Q230 978 253 972L254 978Q232 983 210 1006Z')
 c.restore()
 lettering(c,'jetBlue',port?786:238,950,119,30,'white',500)
}
export function jetBlueKit(c,selector,reg,waves){
 c.save();c.scale(c.canvas.width/1024,c.canvas.height/1024)
 c.fillStyle='#fff'
 if(selector==='3dair/a320-jbu-rb'){
  c.fillRect(0,0,1024,399)
  for(const other of [false,true]){
   side(c,other,reg);engine(c,other)
   if(waves)wave(c,other)
  }
 }else{
  const berries=selector==='a320/jetblue'
  if(berries&&reg!=='N641JB'){
   c.fillRect(54,166,55,17);c.fillRect(914,340,56,17)
  }
  // Alternate Blueberries and original grid paint use different flag positions.
  const boxes=berries?[[711,102,39,14],[276,276,39,14]]:[[687,101,42,16],[291,276,43,16]]
  for(const [x,y,w,h] of boxes){
   c.fillRect(x,y,w,h)
   if(reg)lettering(c,reg,x+w/2,y+h*.795,w-4,h*.58,'#162a42',600)
  }
 }
 c.restore()
}
