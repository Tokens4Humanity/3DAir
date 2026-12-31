import * as T from 'three'
import {houseLayout} from './house-layout.js'
import {markable} from './schemes.js'

// A small atlas for the two-sided lettering, the folded wing from mark.svg
// and, when known, this airframe's registration. The curves are analytic.
function artwork(reg){
 const sheet=document.createElement('canvas')
 sheet.width=2048;sheet.height=512
 const c=sheet.getContext('2d')
 c.save()
 c.translate(8,8);c.scale(12.4,12.4)
 for(const [color,path] of [['#f7fdff','M1 22 38 3 24 38 18 24l12-13-15 11L7 25Z'],['#80e7ff','M18 24 5 35l10-13 15-11Z']]){
  c.fillStyle=color;c.fill(new Path2D(path))
 }
 c.restore()
 c.save()
 c.font='italic 800 320px "Helvetica Neue", Arial, sans-serif'
 const left=c.measureText('3D').width
 c.translate(547,282);c.scale(1410/(left+c.measureText('Air').width),1)
 c.fillStyle='#102858';c.fillText('3D',0,0)
 c.fillStyle='#105ae4';c.fillText('Air',left-6,0)
 c.restore()
 if(reg){
  c.fillStyle='#0f2542';c.textAlign='center';c.font='600 152px Arial'
  c.fillText(reg,1280,465,976)
 }
 const tex=new T.CanvasTexture(sheet)
 tex.colorSpace=T.SRGBColorSpace;tex.flipY=false;tex.anisotropy=12
 return tex
}

const extra={
 p06t:/^AC\.p06t\.Exterior /,
 b737:/^DefaultWhite/,b739:/^DefaultWhite/,b748:/^material-ID2$/,
 b736:/^DefaultWhite/,b773:/^Paint/,c310:/WingMaterial/,bae146:/^BODY$/,
 atr42:/^ac3dmat1(_004)?$/,ask21:/^ASK21$/,q400:/^DefaultWhite/
}
// These conversions have cabin windows in the airline texture only.
// Row heights are fractions of the body radius. A second deck on the
// 747 ends at the hump. Exteriors with actual glazing use their own.
const windows={
 a346:[.2],a380:[0,.69],b744:[-.058,.59],b762:[.2],b763:[.2],b788:[.2],b789:[.2]
}
function coat(m,key){
 const p=m.userData
 if(!m.isMeshStandardMaterial||p.fanPart||p.glaze||p.cabin||p.decal||p.film)return false
 if(p.zone)return ['body','fin','belly','tip'].includes(p.zone)
 return !!(p.painted||p.paint||p.cowl||extra[key]?.test(m.name))
}

// Freeze the rest-pose coordinates on the mesh. The mark stays with the
// rudder and doors during animation. No extra meshes or draw calls.
export function housePaint(scene,id,registration){
 const layout=houseLayout(id)
 if(!layout)return null
 const [nose,length,cx,cy,rx,ry,z,y,size]=layout
 const type=id.renderType||id.type
 const small=id.profile&&type!=='B712'||['C310','ASK2','P06T'].includes(type)
 const reg=!small&&!id.approx&&markable(registration)?registration:''
 const art=artwork(reg)
 const rows=!id.detail&&windows[id.key]
 const titleHeight=type==='A388' ? .354 : /^B74/.test(type) ? .264 :
  /^(?:E1|E2|E7|BCS|CRJ|B73|B3.M)/.test(type) ? .755 : .684
 const kit={on:{value:1},art:{value:art},valid:!!reg,
  fin:{value:new T.Vector4((z-nose)/length,(y-cy)/ry,length/size,ry/size)},
  title:{value:new T.Vector4(type==='B736' ? .328 : .284,titleHeight,Math.min(.131,2.32*ry/length),small?0:1)},
  cabin:{value:new T.Vector4(length,ry,rows?.[0]??0,rows?.[1]??10)},
  dispose:()=>art.dispose()}
 const pt=new T.Vector3(),seen=new Map(),glass=new Map()
 kit.toggle=enabled=>{
  kit.on.value=+!!enabled
  for(const [m,color] of glass){
   if(enabled)m.color.set(0x1d3043)
   else m.color.copy(color)
  }
 }
 scene.updateWorldMatrix(true,true)
 scene.traverse(n=>{
  if(!n.isMesh)return
  const m=n.material
  if(!id.detail&&((id.key==='b748'&&m.name==='DefaultWhite_003')||
    (/^b76[23]$/.test(id.key)&&m.name==='_Silver__004')||
    (/^b78[89]$/.test(id.key)&&m.name==='ac3dmat1_004'))){
   glass.set(m,m.color.clone())
   return
  }
  if(!coat(m,id.key))return
  if(rows)n.material.defines={...n.material.defines,HOUSE_WINDOWS:1}
  if(id.key==='p06t')n.material.defines={...n.material.defines,HOUSE_TECNAM:1}
  if(id.key==='a19n')n.material.defines={...n.material.defines,HOUSE_A19N:1}
  n.material.userData.house=kit
  if(seen.has(n.geometry)){
   if(seen.get(n.geometry).equals(n.matrixWorld))return
   n.geometry=n.geometry.clone()
  }
  seen.set(n.geometry,n.matrixWorld.clone())
  const a=n.geometry.attributes.position
  const uv=new T.BufferAttribute(new Float32Array(a.count*3),3)
  // These small-aircraft conversions use the body material on hardware
  // as well. A coordinate outside the hull leaves that finish intact.
  const hardware=small&&/(?:Wheel|Brake|Gear(?!Door)|\.axe[ADG]B|LightGlass)/i.test(n.name+' '+n.parent?.name)
  for(let i=0;i<a.count;i++){
   pt.fromBufferAttribute(a,i).applyMatrix4(n.matrixWorld)
   uv.setXYZ(i,hardware?2:(pt.x-cx)/rx,(pt.y-cy)/ry,(pt.z-nose)/length)
  }
  n.geometry.setAttribute('houseCoord',uv)
 })
 if(!seen.size){kit.dispose();return null}
 return kit
}

export const houseFragment=`
 if (houseOn>.5) {
  vec3 q=vHouseCoord;
  float x=abs(q.x),y=q.y,s=q.z;
  float lateral=1.-smoothstep(1.015,1.10,x);
  float tail=max(0.,(s-.643)*4.64);
  #ifdef HOUSE_TECNAM
   // Leave the tapered rear fuselage clear of the actual side number.
   tail=max(0.,(s-.726)*6.8);
  #endif
  float curve=-.236-.286*smoothstep(.025,.565,s)+1.845*tail*tail*tail;
  float line=y-curve;
  float aa=clamp(fwidth(line)*.62,.001,.12);
  float fold=smoothstep(.71,.764,s)*smoothstep(.86,.95,y);
  vec3 deep=vec3(.006,.026,.097);
  vec3 blue=vec3(.009,.112,.804);
  vec3 aqua=vec3(.024,.644,.962);
  vec3 base=mix(vec3(.84,.898,.964),vec3(.968,.988,1.),smoothstep(-.4,.63,y));
  vec3 band=mix(deep,blue,smoothstep(-.73,.005,line+.075*tail));
  float blueEdge=1.-smoothstep(-aa,aa,line);
  float pin=1.-smoothstep(.025-aa,.025+aa,abs(line-.08));
  vec3 pigment=mix(base,band,blueEdge);
  pigment=mix(pigment,aqua,pin);
  vec2 fin=(q.zy-houseFin.xy)*houseFin.zw;
  float arc=fin.y-fin.x*.91;
  vec3 rudder=mix(deep,blue,smoothstep(-1.3,1.,arc));
  rudder=mix(rudder,vec3(.036,.409,.981),smoothstep(.46,.51,arc)*.79);
  pigment=mix(pigment,rudder,max(fold,smoothstep(.825,.924,s)*blueEdge));
  // Sample both sides in reading order. Transparent gutters keep distant
  // mip levels and the UV seam clear of neighbouring artwork.
  vec2 crest=clamp(vec2(.5+fin.x,.5-fin.y),.002,.998);
  vec4 logo=texture2D(houseInk,crest*vec2(.25,1.));
  pigment=mix(pigment,logo.rgb,logo.a*step(max(abs(fin.x),abs(fin.y)),.5));
  float side=-sign(q.x);
  vec2 title=vec2(.5+side*(s-houseTitle.x)/houseTitle.z,.5+(houseTitle.y-y)/.401);
  vec4 label=texture2D(houseInk,vec2(.25,0.)+clamp(title,.001,.999)*vec2(.75,.625));
  vec2 number=vec2(.5+side*(s-.661)/.107,.5+(houseTitle.y-y)/.261);
  vec4 letters=texture2D(houseInk,vec2(.25,.625)+clamp(number,.001,.999)*vec2(.75,.375));
  float titles=houseTitle.w*smoothstep(.23,.48,x);
  pigment=mix(pigment,label.rgb,label.a*titles);
  pigment=mix(pigment,letters.rgb,letters.a*titles);
  #if defined(HOUSE_A19N) && defined(USE_MAP)
   // Sample adjacent enamel at the same height over the two serials
   // and nose numbers baked into this specific texture.
   vec2 atlas=vMapUv*880.;
   float clean=atlas.x;
   if(atlas.y>84. && atlas.y<99. && clean>555. && clean<596.)clean=601.;
   if(atlas.y>235. && atlas.y<250. && clean>283. && clean<325.)clean=278.;
   if(atlas.y>135. && atlas.y<149. && clean>114. && clean<136.)clean=110.;
   if(atlas.y>286. && atlas.y<299. && clean>744. && clean<766.)clean=770.;
   vec3 stock=textureGrad(map,vec2(clean/880.,vMapUv.y),dFdx(vMapUv),dFdy(vMapUv)).rgb;
   if(clean!=atlas.x)diffuseColor.rgb=stock;
   if(x>8. && diffuseColor.r>diffuseColor.g*1.7)diffuseColor.rgb=blue;
  #endif
  #ifdef HOUSE_WINDOWS
   float lower=abs(y-houseCabin.z);
   float upper=abs(y-houseCabin.w);
   float row=min(lower,upper);
   float metres=(s-.117)*houseCabin.x;
   float gap=min(min(abs(s-.24),abs(s-.465)),min(abs(s-.623),abs(s-.785)));
   float sidePanel=step(upper<lower ? .38 : .73,x)*step(.109,s)*step(s,.797)*step(.013,gap);
   if(upper<lower && houseCabin.z<0. && (s<.121 || s>.32))sidePanel=0.;
   vec2 glass=abs(vec2((fract(metres/.54)-.5)*.54,row*houseCabin.y))-vec2(.047,.108);
   float radius=length(max(glass,vec2(0.)));
   float edge=clamp(.65*(fwidth(metres)+fwidth(y)*houseCabin.y),.004,.19);
   float cut=1.-smoothstep(.082-edge,.082+edge,radius);
   pigment=mix(pigment,vec3(.012,.024,.044),cut*sidePanel);
  #endif
  diffuseColor.rgb*=mix(vec3(1.),pigment,lateral);
 }
`
