import {regionalKit} from './regional-paint.js'
import {jetBlueKit} from './jetblue.js'
import * as T from 'three'
import {DecalGeometry} from 'three/addons/geometries/DecalGeometry.js'

// Paint coordinates are defined for a specific UV unwrap. A different shape
// or a historic paint scheme must never inherit these coordinates.
const usMark=/^N[0-9]{1,5}[A-Z]{0,2}$/
const hdJet={name:'UnitedExpress_surface',width:4096,valid:usMark,marks:[]}
const hdCrj={name:'JZA_surface',width:2048,valid:usMark,marks:[]}
const kits={
 '3dair/a320-jbu-rb':{name:'AAL_surface',width:1024,valid:usMark,marks:[],jetBlue:true},
 'a320/jetblue':{name:'JBU-blueberries_surface',width:1024,valid:usMark,marks:[],jetBlue:true},
 'e75l/american':hdJet,'e75l/united':hdJet,
 'e75l/delta':{name:'Delta_surface',width:2048,valid:usMark,marks:[[563,394,83,22],[1384,799,84,21]]},
 '3dair/crj900-aal-rb':hdCrj,'3dair/crj900-ual-rb':hdCrj,
 '3dair/crj900-dal-rb':{...hdCrj,marks:[[1254,210,96,19],[679,571,92,20]]},
 'a21n/delta':{name:'DAL_surface',width:4096,valid:/^N[0-9]{1,5}[A-Z]{0,2}$/,marks:[
  [3035,322,158,43],[897,1119,159,44]
 ]},
 '3dair/a35k-baw-rb':{name:'a350xwb_surface',width:2048,valid:/^G-[A-Z]{4}$/,marks:[
  [1225,502,69,16],[1306,1158,71,17]
 ]}
}
function replaceMark(c,box,mark,color){
 const [x,y,w,h]=box
 // Clone a sliver of adjacent blank paint to preserve the coating gradient.
 c.drawImage(c.canvas,x-5,y,3,h,x,y,w,h)
 if(!mark)return
 c.save();c.fillStyle=color
 c.font='600 '+Math.round(h*.91)+'px Arial'
 c.textAlign='center';c.textBaseline='middle'
 c.translate(x+w/2,y+h*.54)
 c.scale((w*.93)/c.measureText(mark).width,1)
 c.fillText(mark,0,0)
 c.restore()
}
const legacy={
 'e175/DAL':kits['e75l/delta'].marks,
 'e175/UAL':[[378,493,78,22],[1599,895,78,21]],
 'e170/DAL':[[589,388,80,24],[1390,795,81,24]]
}
// Delta Connection is the brand. Its operator is a separate, smaller
// two-line marking on the port side of these specific 2K paint kits.
const operators={EDV:'Endeavor Air',RPA:'Republic Airways',SKW:'SkyWest Airlines'}
const doorInk=new WeakMap()
const doorMarks={
 'e170/DAL':[433,890,900,77,13,9],
 'e175/DAL':[444,891,899,62,10,7],
 'e75l/delta':[444,891,899,62,10,7],
 '3dair/crj900-dal-rb':[205,286,292,62,8,7]
}
export function deltaOperator(id){
 if(id.approx||id.recovered||id.brand!=='DAL'||id.paint!=='DAL')return ''
 const code=id.operating||((id.verified||id.viaPartner)?id.op:'')
 const fits=code==='SKW'||(id.key==='crj900'?code==='EDV':code==='RPA')
 return fits&&['e170','e175','e75l','crj900'].includes(id.key)?code:''
}
function doorOperator(c,selector,code){
 const box=doorMarks[selector]
 if(!box||c.canvas.width!==2048)return
 const [x,top,line,width,height,size]=box
 const name=Object.hasOwn(operators,code)?operators[code]:''
 // Remove both lines of the donor's Compass / Shuttle America legend.
 const h=line+height-top
 c.drawImage(c.canvas,x-9,top,3,h,x-3,top,width+5,h)
 if(!name)return
 // The original outlines only span 4–9 pixels at atlas resolution. Keep
 // the small print independent of the full texture for close inspections.
 const label=document.createElement('canvas'),scale=12
 label.width=(width+4)*scale;label.height=(h+2)*scale
 const ctx=label.getContext('2d')
 ctx.font='500 '+(size*.85*scale)+'px Arial'
 ctx.fillText('Operated by',2*scale,(line-top-.5)*scale,width*scale)
 ctx.font='500 '+size*scale+'px Arial'
 ctx.fillText(name,2*scale,(1+line-top+size)*scale,width*scale)
 const mask=new T.CanvasTexture(label)
 mask.flipY=false;mask.anisotropy=12
 const rect=new T.Vector4((x-2)/c.canvas.width,(top-1)/c.canvas.height,(width+4)/c.canvas.width,(h+2)/c.canvas.height)
 doorInk.set(c.canvas,{mask,rect})
}
export function operatorPrint(material){
 const map=material.map,print=doorInk.get(map?.image)
 if(!print)return
 const {mask,rect}=print
 const prev=material.onBeforeCompile,key=material.customProgramCacheKey()
 // Switching to the factory coat also changes the texture and shader key.
 material.customProgramCacheKey=()=>key+(material.map===map?'-door-operator':'')
 material.onBeforeCompile=function(shader,renderer){
  prev.call(this,shader,renderer)
  if(this.map!==map)return
  shader.uniforms.doorMask={value:mask}
  shader.uniforms.doorRect={value:rect}
  shader.fragmentShader='uniform sampler2D doorMask; uniform vec4 doorRect;\n'+shader.fragmentShader
   .replace('#include <color_fragment>',`
    #include <color_fragment>
    {
     vec2 st=(vMapUv-doorRect.xy)/doorRect.zw;
     vec2 dx=dFdx(st),dy=dFdy(st);
     if(all(lessThan(abs(st-.5),vec2(.5)))) {
      float opacity=textureGrad(doorMask,st,dx,dy).a;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.0097,.0222,.0513),opacity);
     }
    }
   `)
 }
 map.addEventListener('dispose',()=>mask.dispose())
}
export function legacyRegistration(image,key,brand,reg,operator){
 const mark=usMark.test(reg)?reg:''
 if(key==='a320'&&brand==='JBU'&&image.width===1024&&image.height===1024){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=2048
  const c=canvas.getContext('2d')
  c.drawImage(image,0,0,canvas.width,canvas.height)
  jetBlueKit(c,'a320/JBU',mark,false)
  return {canvas,mark}
 }
 // This 4K kit already has clean registration panels alongside both flags.
 if(key==='b764'&&(brand==='UAL'||brand==='DAL')&&image.width===4096&&mark){
  const canvas=document.createElement('canvas')
  canvas.width=image.width;canvas.height=image.height
  const c=canvas.getContext('2d')
  c.drawImage(image,0,0)
  c.font='600 32px Arial';c.fillStyle='#192837'
  c.textAlign='center';c.textBaseline='middle'
  for(const [x,y] of [[2938,196],[1108,755]])c.fillText(mark,x,y,140)
  return {canvas,mark}
 }
 const boxes=legacy[key+'/'+brand]
 if(!boxes||image.width!==2048)return null
 const canvas=document.createElement('canvas')
 canvas.width=image.width;canvas.height=image.height
 const c=canvas.getContext('2d')
 c.drawImage(image,0,0)
 doorOperator(c,key+'/'+brand,operator)
 for(const box of boxes)replaceMark(c,box,mark,'#172e52')
 return {canvas,mark}
}
function sheet(body,kit,f,selector,operator){
 const cache=new Map()
 body.traverse(n=>{
  const m=n.material
  // The A320 repaint template punches a white hole in its separate
  // wingtip texture. Both fences share this island. In base mode the
  // rig suppresses pigmented portions of secondary maps.
  if(selector==='3dair/a320-jbu-rb'&&n.isMesh&&m.name==='tex_surface'&&m.map?.image?.width===1024&&!(m.map.image instanceof HTMLCanvasElement)){
   const canvas=document.createElement('canvas'),source=m.map.image
   canvas.width=source.width;canvas.height=source.height
   const c=canvas.getContext('2d')
   c.drawImage(source,0,0)
   c.fillStyle='#0a2958';c.fillRect(282,425,57,58)
   m.map.source=new T.TextureSource(canvas);m.map.needsUpdate=true
  }
  if(!n.isMesh||m.name!==kit.name||!m.map||m.map.image.width!==kit.width)return
  const t=m.map
  if(!cache.has(t.image)){
   const canvas=document.createElement('canvas')
   const scale=kit.jetBlue?(selector==='3dair/a320-jbu-rb'?4:2):1
   canvas.width=t.image.width*scale;canvas.height=t.image.height*scale
   const c=canvas.getContext('2d')
   c.drawImage(t.image,0,0,canvas.width,canvas.height)
   if(kit.jetBlue)jetBlueKit(c,selector,kit.valid.test(f.reg)?f.reg:'',
    f.reg==='N708JB'&&(!f.id||f.id==='A97310'))
   doorOperator(c,selector,operator)
   for(const box of kit.marks)replaceMark(c,box,kit.valid.test(f.reg)?f.reg:'','#172e52')
   if(kit===hdJet||kit===hdCrj)regionalKit(c,selector,f.reg)
   if(selector==='a21n/delta'){
    const number=({'N526DE':'5026','N501DA':'5001'})[f.reg]||''
    for(const box of [[663,3142,55,23],[3383,3142,55,23]])replaceMark(c,box,number,'#f5f8ff')
   }
   cache.set(t.image,canvas)
  }
  // Several mesh materials can share the bitmap with distinct UV transforms.
  const next=new T.CanvasTexture(cache.get(t.image))
  next.colorSpace=T.SRGBColorSpace;next.flipY=false
  for(const key of ['offset','repeat','center','matrix'])next[key].copy(t[key])
  for(const key of ['channel','rotation','wrapS','wrapT','matrixAutoUpdate'])next[key]=t[key]
  m.map=next;t.dispose()
 })
 return cache.size>0&&kit.valid.test(f.reg)
}
function ink(text){
 const c=document.createElement('canvas')
 c.width=512;c.height=128
 const ctx=c.getContext('2d')
 ctx.fillStyle='#182a49';ctx.font='700 107px Arial'
 ctx.textBaseline='middle';ctx.textAlign='center'
 ctx.fillText(text,256,69,500)
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=16
 return map
}
function united(body,reg){
 if(!/^N\d{1,5}[A-Z]{0,2}$/.test(reg))return false
 body.updateMatrixWorld(true)
 const receivers=[]
 body.traverse(n=>{
  if(n.isMesh&&/^AFR(1blanc|3)_surface$/.test(n.material.name)&&!n.userData.m)receivers.push(n)
 })
 const map=ink(reg)
 const material=new T.MeshStandardMaterial({map,transparent:true,roughness:.36,metalness:.08,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,depthWrite:false})
 material.userData.decal=true
 let count=0
 for(const sign of [-1,1]){
  const pos=new T.Vector3(sign*2.85,4.86,55.15),orient=new T.Euler(0,sign*Math.PI/2,0),size=new T.Vector3(1.75,.46,1.35)
  for(const target of receivers){
   const geo=new DecalGeometry(target,pos,orient,size)
   if(!geo.attributes.position.count){geo.dispose();continue}
   const part=new T.Mesh(geo,material)
   part.name='Aft registration';part.renderOrder=1;body.add(part);count++
  }
 }
 if(!count){material.dispose();map.dispose()}
 return !!count
}
export function identifyAirframe(body,meta,f,operator){
 const kit=kits[meta.selector]
 if(kit)return sheet(body,kit,f,meta.selector,operator)
 if(meta.selector==='b77w/united')return united(body,f.reg)
 return false
}
