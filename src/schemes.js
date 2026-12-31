// Orthographic side artwork. A station is one thousandth of fuselage length.
// The window line is y=0. Draw letters independently on the two sides. The
// nose is at x=0 on the port side, and x=1000 when viewed from starboard.
const files={
 latam:['latam'],gol:['gol'],azul:['azul','azul-flag'],airasia:['airasia','airasia2'],
 jetstar:['jetstar','jetstar-star'],jetstarJapan:['jetstar','jetstar-star'],virgin:['virgin'],
 indigo:['indigo'],peach:['peach'],solaseed:['solaseed','solaseed-symbol'],ups:['ups'],cargolux:['clx-symbol','clx-title'],
 jair:['crane','jia'],malaysia:['wau','malaysia'],eurowings:['ewg-title'],scoot:[],transavia:['tra-symbol','tra-title'],tui:['tui','tui-symbol'],allegiant:['aay']
}
export const artworkFor=scheme=>files[scheme]
export const markable=s=>typeof s==='string'&&/^(?:N[1-9]\d{0,4}[A-Z]{0,2}|[A-Z0-9]{1,2}-[A-Z0-9]{2,5}|JA[0-9][A-Z0-9]{3})$/.test(s)&&s.length<=8
const ink='#152845',white='#fafbfd'
const deg=Math.PI/180
function draw(c,art,scheme,d,reg,side){
 const {length:L,peak,windowY,type}=d
 const jet=type.startsWith('B78'),neo=type==='A21N'||type==='A321'
 const high=(peak-windowY)/L*1000
 const f=37.57/L
 const nameX=jet?232:neo?216:260
 const nameY=jet?-18:-20*f
 const regX=jet?742:neo?727:type==='B748'?792:type==='B737'?694:scheme==='malaysia'?658:701
 const regY=jet?-18:neo?-17:-15
 let titleColor=ink,coat=white,cowl=white,tip=white,cowlArt
 const shape=(path,color)=>{c.fillStyle=color;c.fill(new Path2D(path))}
 const block=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h)}
 const line=(path,color,width)=>{c.strokeStyle=color;c.lineWidth=width;c.stroke(new Path2D(path))}
 const oval=(x,y,rx,ry,color,angle=0)=>{c.fillStyle=color;c.beginPath();c.ellipse(x,y,rx,ry,angle*deg,0,Math.PI*2);c.fill()}
 function print(text,x,y,w,h,color,angle=0,font='600'){
  c.save();c.translate(x,y);c.rotate(angle*deg);c.scale(side?-1:1,1)
  c.font=font+' 100px Arial, sans-serif'
  const box=c.measureText(text)
  c.scale(w/box.width,h/Math.max(1,box.actualBoundingBoxAscent+box.actualBoundingBoxDescent))
  c.textAlign='center';c.fillStyle=color;c.fillText(text,0,(box.actualBoundingBoxAscent-box.actualBoundingBoxDescent)/2)
  c.restore()
 }
 function mark(name,x,y,w,h=0,angle=0,tint=null){
  const img=art[name]
  if(!h)h=img.height/img.width*w
  c.save();c.translate(x,y);c.rotate(angle*deg);c.scale(side?-1:1,1)
  if(tint){
   const buf=document.createElement('canvas')
   buf.width=1024;buf.height=Math.round(1024*h/w)
   const pad=buf.getContext('2d')
   pad.drawImage(img,0,0,buf.width,buf.height)
   pad.globalCompositeOperation='source-in';pad.fillStyle=tint;pad.fillRect(0,0,buf.width,buf.height)
   c.drawImage(buf,-w/2,-h/2,w,h)
  }else c.drawImage(img,-w/2,-h/2,w,h)
  c.restore()
 }
 function skin(color=white){
  coat=color
  block(-6,-278,1012,430,color)
 }
 // Separate transform along the inclined leading edge of each specific fin.
 // A 37.57 m airframe has a 196-unit exposed fin above the window line.
 function tail(fn){
  c.save()
  const t=(high-27)/169,s=neo?.90:type==='B748'?.97:type==='E295'?.81:type==='B737'?1.08:1
  c.translate(type==='B788'?983:type==='A20N'?990:1000,-27)
  c.scale(s,t)
  c.translate(-1000,27)
  fn();c.restore()
 }
 const baseFin=(color)=>shape('M699 -250 H1040 V-32 H768 L695 -65Z',color)
 const centeredTip=(x,color)=>{tip=color;cowl=x}
 if(scheme==='latam'){
  const navy='#181955',blue='#272873',red='#ee1648'
  skin()
  const start=jet?767:787
  shape('M'+start+' 61 Q'+(start+12)+' 2 '+(start+58)+' -36 L885 -79 L1020 -170 V-19 Q962 11 '+start+' 61',navy)
  shape('M'+start+' 61 L'+(start+65)+' 1 L1004 -25 L986 -2Z',blue)
  tail(()=>{
   shape('M776 16 L809 -41 L756 -187 L1007 -203 L1020 -48 L896 -23Z',navy)
   shape('M771 -40 L966 -84 L1010 -67 L1010 -51 L907 -29Z',blue)
   shape('M798 -64 L1016 -120 L1014 -102 L819 -48Z','#d4d7e7')
   shape('M833 -61 L914 -89 L995 -114 L971 -79 L876 -72Z',red)
   shape('M914 -89 L995 -114 L971 -79Z','#b31946')
   shape('M822 -96 L958 -170 L1004 -182 L1004 -135Z',blue)
   shape('M888 -139 L952 -180 L997 -168 L927 -148Z',red)
   shape('M874 -177 L929 -203 L1008 -203 L1008 -164 L963 -173 L912 -161Z',white)
  })
  mark('latam',jet?185:neo?221:266,nameY,jet?115:174*f,jet?18:32*f)
  tip=navy
 }else if(scheme==='gol'){
  const orange='#f3500b',gray='#afb4b7'
  skin()
  shape('M710 75 Q768 19 759 -19 Q821 31 914 -1 L929 23 L823 66Z',gray)
  shape('M729 64 Q802 18 786 -19 Q844 15 936 -23 L1006 -172 V16 Q823 41 759 79Z',orange)
  tail(()=>{
   shape('M785 -5 Q873 -56 783 -169 L1040 -245 V-45 Q940 -8 886 7Z',orange)
   oval(911,-103,57,123,'#a8acae',-13)
   oval(915,-106,44,114,white,-13)
   shape('M902 -191 Q975 -138 951 -34 L1042 -70 L1040 -212Z',orange)
  })
  mark('gol',291,4,162*f,64*f)
  print('voegol.com.br',547,-19,92,7,'#74787b')
  cowl=orange;tip=orange
  cowlArt=()=>{block(84,-276,43,168,white);mark('gol',170,-193,77,31,0,white)}
 }else if(scheme==='azul'){
  const navy='#071d42'
  skin()
  const e2=type==='E295'
  shape('M0 80 Q105 41 302 40 L625 38 Q747 37 859 19 L1005 -20 L1010 63 L0 105Z',navy)
  tail(()=>{
   shape('M737 -37 L750 -216 L1014 -219 L1012 -19 Q890 -15 737 -37Z',navy)
   mark('azul-flag',e2?922:921,-99,e2?91:86,e2?97:88)
  })
  mark('azul',neo?213:e2?255:250,-21.5*f,163*f,32.5*f)
  cowl=navy;tip=navy
  cowlArt=()=>print('voeazul.com.br',166,-193,100,11,white)
 }else if(scheme==='airasia'){
  const red='#e5002a'
  skin()
  shape('M180 -80 Q132 5 216 78 H785 Q723 14 789 -75Z',red)
  shape('M849 -81 Q804 -12 985 44 L1030 35 V-260 H680 L706 -50Z',red)
  tail(()=>{baseFin(red);mark('airasia',922,-108,153,51,-62)})
  mark('airasia2',382,-4,416*f,60*f,0,white)
  print('Now Everyone Can Fly',672,-19,122,8,white)
  tip=red
  cowlArt=()=>{oval(165,-193,46,46,red);mark('airasia',165,-193,87,36)}
 }else if(scheme==='jetstar'||scheme==='jetstarJapan'){
  const orange='#ff490e',silver='#c5c6ca'
  const newer=type==='A21N'||type==='A20N'
  skin(newer?'#d4d6db':silver)
  shape('M0 91 Q223 50 537 43 C682 39 780 18 816 -18 L936 -27 L1009 -17 V47 H804 L425 84Z',orange)
  tail(()=>{
   shape('M693 66 L812 -12 L753 -69 L782 -217 L1041 -207 L1038 24Z',newer?orange:coat)
   print('Jet',925,-113,125,51,'#101114',-66,'900')
   mark('jetstar-star',846,-37,118,108,0,'#f5f6f7')
   mark('jetstar-star',846,-37,107,98)
  })
  mark('jetstar',jet?191:neo?221:270,-20.3*f,205*f,38*f)
  if(newer)print('jetstar.com',213,14,70,7.5,orange,0,'bold')
  else if(!jet)print('jetstar.com',707,-27,80,7.7,'#2c3034')
  cowl=newer?'#e1e3e5':'#e6e8eb';tip=orange
 }else if(scheme==='virgin'){
  const red='#ec092a'
  skin()
  print('virgin australia',286,-20,269,29,'#7f858c',0,'400')
  tail(()=>{
   c.save();c.translate(922,-95);c.transform(1,0,-.335,1,0,0)
   mark('virgin',0,0,111,113,side?0:-7)
   c.restore()
  })
  cowl=white;tip=red;cowlArt=()=>block(69,-276,65,161,red)
 }else if(scheme==='indigo'){
  const navy='#151a83',light='#63aee9'
  skin()
  shape('M64 83 Q116 26 298 34 L757 28 Q897 3 941 -39 L1020 -44 V48 L734 100Z',navy)
  tail(()=>{
   shape('M764 42 L827 -45 L864 -204 H1030 V-19 L908 23Z',navy)
   shape('M825 -62 L909 -201 L1020 -200 L1020 -94 L877 -107Z',white)
   shape('M834 -95 L910 -194 L1020 -189 L1020 -128 L908 -145Z',light)
   shape('M878 -200 H1020 V-149 L913 -170Z',white)
   print('IndiGo',942,-160,61,14,'#15287f',28)
  })
  mark('indigo',neo?217:259,nameY,163*f,36*f)
  cowl=navy;tip=navy;cowlArt=()=>print('goIndiGo.in',167,-195,93,15,white)
 }else if(scheme==='peach'){
  const rose='#ad1478',orchid='#8138a8'
  skin()
  shape('M42 59 L218 42 L562 -67 H1052 V0 L783 63 H237Z',rose)
  shape('M361 77 L802 -74 L918 -30 L747 16 L877 30 L555 85Z',orchid)
  shape('M560 -7 L758 -73 L779 -30 L883 -21 L760 9Z','#cc439b')
  tail(()=>{
   baseFin(rose)
   shape('M827 -64 L893 -114 L970 -54 L953 -30 L1011 -14 L897 -26Z',orchid)
   mark('peach',925,-107,163,43,-66,white)
  })
  mark('peach',nameX,-20,147*f,34*f)
  cowl=rose;tip=orchid
 }else if(scheme==='solaseed'){
  const lime='#bfda02'
  skin()
  shape('M0 91 Q230 28 713 39 L947 13 L949 40 L808 100Z','#829084')
  tail(()=>{baseFin(lime);mark('solaseed-symbol',921,-104,74,93,0,white)})
  mark('solaseed',271,-24,208,34)
  centeredTip(lime,lime)
 }else if(scheme==='cargolux'){
  skin()
  const red='#b61634',blue='#1176ba'
  shape('M757 -28 L763 -48 L783 -196 H1020 L1021 -8 L861 4Z',red)
  tail(()=>mark('clx-symbol',921,-96,79,91,0,white))
  shape('M334 5 H770 Q842 3 966 -51 L981 -54 Q851 11 775 15 L334 15Z',red)
  shape('M334 20 H775 Q854 17 980 -49 L1005 -53 Q861 29 776 29 H334Z',blue)
  mark('clx-title',232,22,187,39)
 }else if(scheme==='ups'){
  const brown='#36231b'
  skin('#fbfbf6')
  shape('M87 71 Q309 18 679 31 Q792 35 862 -57 L920 -236 H1036 V49 L863 49 Q759 109 343 82Z',brown)
  shape('M254 34 Q551 10 733 29 L845 53 L785 66 Q615 13 254 39Z','#edae23')
  tail(()=>mark('ups',924,-98,72,93))
  print('Worldwide Services',217,16,198,16,brown,0,'italic 700')
  titleColor=white
 }else if(scheme==='malaysia'){
  skin()
  const red='#e91d39',navy='#122f6c'
  shape('M209 86 Q382 31 547 14 Q612 8 654 0 L992 -39 Q831 -38 753 -31 Q596 -23 520 -2 Q356 33 209 86Z',red)
  shape('M280 75 Q394 39 495 -46 Q489 -22 437 10 Q468 17 534 -3 Q399 61 280 75Z',navy)
  shape('M73 87 C133 59 258 72 368 23 L431 15 L343 66 L199 93 L88 88Z',navy)
  shape('M307 38 Q383 32 517 -29 Q470 -1 448 10 Q410 32 373 38Z',white)
  tail(()=>mark('wau',924,-99,91,72))
  mark('malaysia',282,-21,247,28)
  cowlArt=()=>mark('malaysia',171,-198,99,13)
  tip=white
 }else if(scheme==='jair'){
  skin(white)
  tail(()=>mark('crane',919,-99,type==='E170'?90:86,86))
  mark('jia',320,0,180,35)
  oval(208,-22,5.4,5.4,'#c71727')
  print('JAPAN AIRLINES',781,14,92,7.3,'#22252b',0,'italic 700')
  tip=white
 }else if(scheme==='scoot'){
  const yellow='#ffbc00'
  skin()
  shape('M0 -200 H90 Q151 -24 198 -39 Q292 -58 473 -41 C310 -12 375 57 87 70 L-9 94Z',yellow)
  shape('M575 53 L796 -12 L858 -98 H1010 V25 Q936 18 806 34 Q710 48 575 53Z',yellow)
  tail(()=>{
   baseFin(yellow)
   print('scoot',924,-104,147,49,'#18212c',-64,'900')
   print('scoot',921,-105,147,49,white,-64,'900')
  })
  print('flyscoot.com',neo?240:242,5,277*f,39*f,'#35393b',side?-12:12,'700')
  print('flyscoot.com',neo?239:241,3,277*f,39*f,white,side?-12:12,'700')
  tip=yellow
 }else if(scheme==='eurowings'){
  const cyan='#5cbfdb',pink='#a90551',rasp='#84123d'
  skin()
  shape('M530 62 C650 42 744 -17 779 -101 L874 -209 H916 L796 -53 Q709 33 590 68Z',cyan)
  shape('M625 66 Q739 31 793 -32 L921 -193 H978 L842 -43 Q770 42 625 66Z',pink)
  shape('M689 71 Q804 22 857 -40 L981 -177 L1002 -147 L889 -31 L820 13 Q767 48 689 71Z',rasp)
  shape('M718 62 Q865 6 931 -61 L996 -122 V-82 L924 -12 Q834 41 718 62Z','#b6bac1')
  mark('ewg-title',nameX,-20*f,207*f,31*f)
  tip=pink
 }else if(scheme==='transavia'){
  const green='#00c86a'
  skin()
  tail(()=>{baseFin(green);mark('tra-symbol',921,-101,108,108,0,null)
   c.save();oval(921,-101,44,44,white);c.restore()
   print('t',921,-100,51,68,green,0,'900')
  })
  mark('tra-title',neo?297:325,0,327*f,64*f)
  cowlArt=()=>mark('tra-symbol',168,-193,77,77)
  tip=green
 }else if(scheme==='tui'){
  const mist='#76bdf1',blue='#25539f',deep='#112b52'
  skin()
  shape('M-16 -96 L764 -62 C615 7 534 -77 413 -27 Q255 43 -16 11Z',mist)
  shape('M-5 24 Q85 40 243 57 L165 95 L-12 98Z','#b7c8d3')
  shape('M334 39 Q553 -50 746 -11 L865 13 Q577 -1 487 69Z',mist)
  shape('M528 -45 Q572 -14 718 -27 L1007 -149 V21 Q933 11 765 4 Q602 2 528 -45Z',blue)
  shape('M618 -54 Q759 -14 926 -43 L1005 -57 V-17 Q816 -3 719 -20 L641 -27Z',deep)
  tail(()=>{
   shape('M719 -95 Q762 -49 958 -37 L1002 -54 V-236 H777Z',mist)
   mark('tui-symbol',923,-99,85,69,-12)
  })
  mark('tui',jet?200:227,-9,jet?86:109,jet?37:48)
  cowlArt=()=>print('TUI.COM',167,-194,108,25,'#142d49')
  tip=blue;titleColor=white
 }else if(scheme==='allegiant'){
  const blue='#163979',sun='#fbb70c'
  skin()
  shape('M-21 25 Q211 31 310 40 Q499 54 690 25 L894 -26 L859 -113 L1047 -234 L1035 -19 L808 35 L599 82 L-20 89Z',blue)
  tail(()=>{
   baseFin(blue)
   for(let j=0;j<20;j++){
    c.save();c.translate(843,-61);c.rotate(j*Math.PI/10)
    shape('M0 -5 L165 -8 L0 4Z',j%2?sun:'#f58317');c.restore()
   }
   oval(843,-61,47,47,sun)
  })
  mark('aay',284,-18,206,69)
  cowl=blue;tip=blue
 }else throw Error('Unsupported airline kit '+scheme)
 // Legible stencil for an observed tail only, never a placeholder number.
 if(reg){
  const under=scheme==='ups'||scheme==='cargolux'
  const asia=scheme==='airasia'
  const color=scheme==='airasia'||scheme==='peach'||scheme==='malaysia'?white:titleColor
  print(reg,asia?669:regX,under?41:asia?17:regY,Math.min(73,reg.length*8.15)*Math.min(1,f*1.25),Math.min(11,10*f),color)
 }
 // Structural cues are scaled in metres and the same on every paint.
 c.save();c.globalAlpha=.6
 for(let x=650/L;x<995;x+=2120/L)line('M'+x+' '+(-33*f)+'v'+(85*f),'rgba(44,59,76,.26)',.16*f)
 for(const y of [-32,-8,8,32])line('M73 '+(y*f)+' H896','rgba(39,53,64,.28)',.105*f)
 c.restore()
 // Reserved space above the forward fuselage for separately projected
 // nacelles and winglets. Mechanical components retain their own materials.
 block(8,-275,320,174,cowl)
 cowlArt?.()
 block(346,-275,46,55,tip)
}
export function drawKit(art,scheme,d,reg,shape){
 const canvas=document.createElement('canvas')
 const scale=4096/1000,half=Math.round(4096*shape)
 canvas.width=4096;canvas.height=2*half
 const c=canvas.getContext('2d',{alpha:false})
 c.imageSmoothingQuality='high'
 for(let i=0;i<2;i++){
  c.save();c.translate(0,i*half)
  c.beginPath();c.rect(0,0,4096,half);c.clip()
  c.scale(scale,half/(shape*1000));c.translate(0,275)
  draw(c,art,scheme,d,reg,i===1)
  c.restore()
 }
 return canvas
}
