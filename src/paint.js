// The A320 paint kit maps the port side left to right, the starboard side
// right to left. Use vector detail so the registration can follow the live tail.
export function deltaMark(c,x,y,width){
 c.save();c.translate(x,y);c.scale(width/72,width/72)
 const shape=(d,color)=>{c.fillStyle=color;c.fill(new Path2D(d))}
 shape('M0 10 6 0 12 10 6 7Z','#e51c3e')
 shape('M0 10 6 0 6 7Z','#b51031')
 shape('M0 11 6 8 12 11 6 10Z','#9a112d')
 c.font='900 11.6px Arial'
 c.fillStyle='#06396a'
 for(let i=0;i<5;i++)c.fillText('DELTA'[i],16+i*11.68,10.4)
 c.restore()
}
export function flag(c,x,y){
 c.fillStyle='#fff';c.fillRect(x,y,7.8,4.6)
 for(let i=0;i<7;i++){c.fillStyle='#b9162d';c.fillRect(x,y+i*.7,7.8,.35)}
 c.fillStyle='#123460';c.fillRect(x,y,3.8,2.4)
 for(let i=0;i<5;i++)for(let j=0;j<4;j++){c.fillStyle='#fff';c.fillRect(x+.31+.7*i,y+.33+j*.5,.23,.21)}
}
function flank(c,side,reg){
 const dy=side?87:0
 const xx=x=>side?512-x:x
 c.save();c.translate(0,dy)
 c.beginPath();c.rect(0,34,512,78);c.clip()
 c.fillStyle='#fbfcff';c.fillRect(0,34,512,78)
 c.save()
 if(side){c.translate(512,0);c.scale(-1,1)}
 // The lower sweep is a separate paint region in this projection.
 const path=new Path2D('M0 93 Q45 91 88 86 Q140 80 192 80 L345 80 Q403 81 472 63 L515 49 L515 116 L0 116 Z')
 c.fillStyle='#102851';c.fill(path)
 c.lineWidth=.16;c.strokeStyle='#172e51';c.stroke(path)
 // Fine panel joints and their fasteners are rendered at camera
 // resolution. The operator texture only needs the painted markings.
 c.lineWidth=.12;c.strokeStyle='rgba(245,248,255,.3)'
 for(let x=45;x<410;x+=7.1){
  c.beginPath();c.moveTo(x,87);c.lineTo(x,110);c.stroke()
 }
 for(const [x,y,w,h] of [[85,83,27,17],[329,83,29,17],[364,82,16,12]]){
  if(!side)continue
  c.beginPath();c.roundRect(x,y,w,h,1.2);c.stroke()
  c.fillStyle='#c4cbd1';c.fillRect(x+w/2,y+2,1,.6)
 }
 c.restore()
 // Port and starboard text are never mirrored.
 deltaMark(c,side?350:84,44.1,78)
 flag(c,side?169.5:334,50)
 c.fillStyle='#172944';c.font='bold 4.65px Arial'
 c.textAlign=side?'right':'left';c.fillText(reg||'',side?167:345,54.4,28)
 c.textAlign='left'
 // Maintenance markings
 for(let i=0;i<2;i++){
  const x=xx(52+i*22)
  c.fillStyle='#5e6572';c.fillRect(x,77,2.2,.3);c.fillRect(x,77.55,1.9,.2)
 }
 c.restore()
}
export function a320Delta(image,f){
 const c=document.createElement('canvas')
 c.width=c.height=4096
 const ctx=c.getContext('2d')
 ctx.scale(8,8)
 ctx.drawImage(image,0,0,512,512)
 flank(ctx,0,f.reg);flank(ctx,1,f.reg)
 for(const mirror of [false,true]){
  ctx.save()
  if(mirror){ctx.translate(512,0);ctx.scale(-1,1)}
  ctx.fillStyle='#112956';ctx.fillRect(51.5,388,180,123)
  const shape=(path,color)=>{ctx.fillStyle=color;ctx.fill(new Path2D(path))}
  shape('M57 415 L143 415 L173 443 L104 488 L65 498Z','#ec1539')
  shape('M52 419 L127 461 L95 492 L74 479Z','#bd1034')
  shape('M103 479 L172 436 L189 462 L106 510Z','#9b0d2f')
  ctx.strokeStyle='#0a1a39';ctx.lineWidth=.38
  ctx.beginPath();ctx.moveTo(69,388);ctx.lineTo(109,507);ctx.stroke()
  ctx.strokeStyle='rgba(255,255,255,.25)';ctx.lineWidth=.14
  for(let y=402;y<507;y+=10){ctx.beginPath();ctx.moveTo(55,y);ctx.lineTo(178,y);ctx.stroke()}
  ctx.restore()
 }
 return c
}
export function cowlColor(image){
 const c=document.createElement('canvas');c.width=c.height=1
 const ctx=c.getContext('2d')
 const w=image.width/512,h=image.height/512
 ctx.drawImage(image,56*w,210*h,6*w,5*h,0,0,1,1)
 const [r,g,b]=ctx.getImageData(0,0,1,1).data
 return r*65536+g*256+b
}
