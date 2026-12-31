import * as T from 'three'

// Detail overlays for the converted A320-200 side projections. The clear
// openings and station spacing follow Airbus AC 2-7-0 sheets 4–6 (July 2026).
// The latch, fasteners and markings are an illustrative exterior finish.
let decals
export function doorKit(){
 if(decals)return decals
 const c=document.createElement('canvas')
 c.width=3072;c.height=2048
 const g=c.getContext('2d')
 function rectangle(x,y,w,h,r,fill,line,width){
  g.beginPath();g.roundRect(x,y,w,h,r)
  if(fill){g.fillStyle=fill;g.fill()}
  if(line){g.strokeStyle=line;g.lineWidth=width;g.stroke()}
 }
 function spot(x,y,r,fill){
  g.fillStyle=fill;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill()
 }
 function screw(x,y){
  spot(x,y,3,'#9babb4');spot(x,y-1,2.1,'#e1e4e6')
  rectangle(x-1.6,y-.5,3.2,.9,.4,'#596a72')
 }
 function text(s,x,y,size,color,reverse){
  g.save();g.translate(x,y)
  if(reverse)g.scale(-1,1)
  g.fillStyle=color;g.textAlign='center';g.font='bold '+size+'px Arial';g.fillText(s,0,0);g.restore()
 }
 function detail(exit,reverse){
  g.save()
  const w=exit?512:1024,h=exit?1008:2048
  g.translate(exit?2048+(reverse?512:0):(reverse?1024:0),0)
  const inset=exit?42:77
  const rr=exit?79:157
  const grey='#414b55',red='#af2131',bright='#f3f5f6'
  const outline=(f,color,px)=>rectangle(inset+f,55+f,w-2*(inset+f),h-110-2*f,rr-f,null,color,px)
  outline(-7,'#e7ebef',9);outline(0,grey,11);outline(6,'#a4aeb5',4);outline(10,'#edefef',4)
  outline(17,'#b3bcc4',1.8)
  const threshold=h-(exit?109:125)
  rectangle(inset+rr*.66,threshold,w-2*(inset+rr*.66),36,5,'#b6bfc7','#869098',2)
  rectangle(inset+rr*.66,threshold+3,w-2*(inset+rr*.66),9,3,'#485764')
  for(let x=inset+rr*.82;x<w-inset-rr*.82;x+=28)screw(x,threshold+21)
  for(const x of [inset+26,w-inset-26])for(let y=rr+76;y<h-rr-62;y+=46)screw(x,y)
  for(const y of [81,h-81])for(let x=inset+rr;x<w-inset-rr;x+=46)screw(x,y)
  if(exit){
   rectangle(202,103,108,66,8,'#dcdde0',grey,3)
   rectangle(208,109,96,54,4,red)
   text('PUSH',256,142,19,'#fff',reverse)
   const x=reverse?110:402
   g.beginPath();g.moveTo(x,255);g.bezierCurveTo(x,216,x,161,reverse?180:332,139)
   g.lineWidth=6;g.strokeStyle=red;g.stroke()
   g.save();g.translate(reverse?180:332,139);if(reverse)g.scale(-1,1)
   g.beginPath();g.moveTo(6,-6);g.lineTo(-18,0);g.lineTo(1,14);g.closePath();g.fillStyle=red;g.fill();g.restore()
   text('TO OPEN',256,191,12,grey,reverse)
   text('EXIT',w/2,777,27,red,reverse)
   for(const y of [820,828])rectangle(222,y,68,1.8,1,'#687980')
  }else{
   // Position the viewport and stencils independently of the mirrored hinges.
   rectangle(625,788,109,137,53,'#bcc2c4','#586572',6)
   rectangle(635,798,89,117,43,'#233342','#e3edf3',2)
   rectangle(651,811,56,86,26,'#14283d')
   const glass=g.createLinearGradient(650,813,650,901)
   glass.addColorStop(0,'#506c87');glass.addColorStop(.8,'#12253a')
   rectangle(651,810,50,82,24,glass)
   rectangle(330,825,225,323,57,'#e1e6e9','#727d86',4)
   rectangle(341,837,203,296,49,'#c7cfd5','#fcfdff',4)
   rectangle(379,864,128,237,50,'#abb4bd','#707985',5)
   rectangle(389,870,109,218,49,'#d4dade','#f6f7fa',4)
   rectangle(228,918,393,74,18,'#62717a','#2e3942',5)
   rectangle(243,925,364,42,11,'#dae0e5','#80888f',4)
   rectangle(265,929,289,6,3,'#ffffff')
   for(const x of [258,590])screw(x,941)
   rectangle(159,898,60,101,12,'#bec9d0','#566876',3)
   rectangle(160,916,59,57,6,'#d1dbe0','#606b78',3)
   rectangle(607,1075,118,49,6,'#fdfcfb',red,2)
   text('OPEN',666,1106,19,red,reverse)
   g.beginPath();g.moveTo(249,886);g.quadraticCurveTo(284,772,406,755);g.lineWidth=9;g.strokeStyle=red;g.stroke()
   g.beginPath();g.moveTo(435,751);g.lineTo(397,740);g.lineTo(401,775);g.fillStyle=red;g.fill()
   for(const [x,y] of [[169,531],[169,692],[169,1354],[169,1515]]){
    rectangle(x-115,y,142,63,12,'#dbe1e6','#73828d',3)
    rectangle(x-105,y+6,62,47,5,'#b6bfc6','#71818b',2)
    for(const k of [14,45])screw(x-93,y+k)
   }
   for(const y of [397,411,425,439])rectangle(369,y,y===397?210:180,5,1,y===397?red:grey)
   rectangle(735,1358,63,91,5,'#c7d1d5','#768592',3)
   for(const y of [1366,1441])for(const x of [744,789])screw(x,y)
   for(let i=0;i<6;i++)rectangle(365,1750+i*10,170-(i%3)*16,3,1,'#63707e')
  }
  g.restore()
 }
 detail(false,false);detail(false,true);detail(true,false);detail(true,true)
 decals=new T.CanvasTexture(c);decals.flipY=false;decals.anisotropy=8;decals.colorSpace=T.SRGBColorSpace
 return decals
}
export const panelShader=`
 #ifdef USE_MAP
 if(hasPanels>.5){
   vec2 px=vMapUv*512.;
   bool right=px.y>121.;
   if(right)px=vec2(512.-px.x,px.y-87.);
   bool hatch=px.x>175.&&px.x<232.;
   float x=hatch?(px.x<200.?194.325:205.525):(px.x<250.?68.75:396.75);
   vec2 dim=hatch?vec2(8.15,16.75):vec2(15.15,31.8);
   vec2 pt=(px-vec2(x,hatch?64.65:63.7))/dim+.5;
   vec2 tile=vec2(hatch?(right?5.:4.):(right?2.:0.),0.)/6.;
   vec2 atlasUV=tile+pt*(hatch?vec2(1./6.,1008./2048.):vec2(1./3.,1.));
   vec4 kit=texture2D(panelKit,atlasUV);
   if(all(greaterThan(pt,vec2(.001)))&&all(lessThan(pt,vec2(.999))))diffuseColor.rgb=mix(diffuseColor.rgb,kit.rgb,kit.a);
 }
 #endif
`
