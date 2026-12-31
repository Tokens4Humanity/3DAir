import {a320Lights} from './exterior-lights.js'
import {SkyReflections} from './reflections.js'
import {sideNumber} from './registration.js'
import {makeWrap} from './wrap.js'
import {housePaint} from './house-paint.js'
import {separateEngines} from './nacelles.js'
import {gearPanels} from './gear-panels.js'
import {archiveRig} from './archive-rig.js'
import {gearKits} from './aircraft-files.js'
import {aircraftFinish,finishReady} from './finish.js'
import {readyPrograms,yieldToBrowser} from './aircraft-programs.js'
import {regionalCoat} from './regional-paint.js'
import {profileFinish,canMark} from './profile-paint.js'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {deltaOperator,identifyAirframe,legacyRegistration} from './lettering.js'
import {AirlinerRig,SurfaceRig} from './rig.js'
import {a320Delta,cowlColor} from './paint.js'
import {clamp} from './motion.js'
const toRad=Math.PI/180
function skyMap(renderer){
 const canvas=document.createElement('canvas')
 canvas.width=1024;canvas.height=512
 const ctx=canvas.getContext('2d')
 const g=ctx.createLinearGradient(0,0,0,512)
 for(const [p,c] of [[0,'#548bbe'],[.30,'#a5caf2'],[.46,'#e4f2ff'],[.498,'#ffffff'],[.504,'#97a3ad'],[.6,'#6a756e'],[1,'#515a63']])g.addColorStop(p,c)
 ctx.fillStyle=g;ctx.fillRect(0,0,1024,512)
 const tex=new T.CanvasTexture(canvas);tex.mapping=T.EquirectangularReflectionMapping;tex.colorSpace=T.SRGBColorSpace
 const gen=new T.PMREMGenerator(renderer)
 const map=gen.fromEquirectangular(tex)
 gen.dispose();tex.dispose()
 return map
}
const imgLoader=new T.TextureLoader()
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
function prepareTexture(tex){
 tex.colorSpace=T.SRGBColorSpace;tex.flipY=false;tex.anisotropy=12;tex.needsUpdate=true
 return tex
}
async function loadPaint(id,f){
 if(!id.paint||id.profile||id.wrap)return null
 const t=await imgLoader.loadAsync('/paint/'+id.key+'/'+id.paint+'.webp')
 // Reletter this paint kit instead of showing the artist's example airframe.
 const dynamic=id.key==='a320'&&id.paint==='DAL'?a320Delta(t.image,f):regionalCoat(t.image,id.key,id.paint,f.reg)
 const kit=dynamic?{canvas:dynamic,mark:f.reg}:legacyRegistration(t.image,id.key,id.paint,f.reg,deltaOperator(id))
 if(kit){
  t.dispose()
  // A canvas can also just erase a donor number. Only announce markings
  // the selected paint actually accepted.
  const paint=new T.CanvasTexture(kit.canvas)
  paint.userData.lettered=canMark(kit.mark)
  return prepareTexture(paint)
 }
 return prepareTexture(t)
}
function dispose(root){
 const materials=new Set(),textures=new Set()
 root.traverse(n=>{if(n.isMesh){n.geometry.dispose();materials.add(n.material)}})
 for(let m of materials){if(m.map)textures.add(m.map);if(m.normalMap)textures.add(m.normalMap);if(m.emissiveMap)textures.add(m.emissiveMap);if(m.userData.original)textures.add(m.userData.original);if(m.userData.stock)textures.add(m.userData.stock);m.dispose()}
 textures.forEach(t=>{t.dispose()})
}
export class Aircraft {
 constructor(canvas,host){
  if(host){
   this.host=host
   this.pivot=new T.Group();this.pivot.visible=false
   host.scene.add(this.pivot);this.serial=0
   return
  }
  this.canvas=canvas
  this.renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'high-performance'})
  this.renderer.setClearColor(0,0)
  this.renderer.toneMapping=T.ACESFilmicToneMapping
  this.renderer.toneMappingExposure=1.03
  this.renderer.shadowMap.enabled=true
  this.renderer.shadowMap.type=T.PCFShadowMap
  // The first anisotropic texture would otherwise query the limit after
  // the shadow passes and synchronously wait for those draws.
  this.renderer.capabilities.getMaxAnisotropy()
  this.scene=new T.Scene()
  this.camera=new T.PerspectiveCamera(36,1,.25,100000)
  this.fixedProbe=import.meta.env.DEV&&new URLSearchParams(location.search).get('reflection')==='fixed'
  this.scene.environmentIntensity=.78
  this.sun=new T.DirectionalLight(0xfff0d7,2.1)
  this.sun.position.set(-46,68,-31)
  this.sun.castShadow=true
  this.sun.shadow.mapSize.set(2048,2048)
  Object.assign(this.sun.shadow.camera,{near:1,far:220})
  this.sun.shadow.normalBias=.023
  this.sun.shadow.bias=-.00015
  this.sun.shadow.radius=2
  this.hemisphere=new T.HemisphereLight(0xd2ebff,0xd3c6b6,.65)
  this.scene.add(this.sun,this.hemisphere)
  this.warmWhite=new T.Color(0xffb779);this.coolWhite=new T.Color(0xfff6e8)
  this.nightBlue=new T.Color(0x719ce6);this.skyBlue=new T.Color(0xcfe7ff)
  this.nightEarth=new T.Color(0x49577b);this.earthTint=new T.Color(0xc3b4a1)
  this.pivot=new T.Group();this.scene.add(this.pivot)
  this.serial=0
  canvas.addEventListener('webglcontextlost',()=>{
   this.preparing=null
   // Detach the old context's disposal listeners while its handles still
   // belong to it. Keep the CPU copies and pose for the restored frame.
   this.releaseResources()
   this.env?.dispose();this.env=null;this.scene.environment=null
   this.skyReflections?.filter?.dispose();this.skyReflections=null
  })
  canvas.addEventListener('webglcontextrestored',()=>this.renderer.capabilities.getMaxAnisotropy())
 }
 environment(target){
  this.env?.dispose()
  this.env=target
  this.scene.environment=target.texture
 }
 prepareSky(){
  if(this.env)return
  if(this.fixedProbe)this.environment(skyMap(this.renderer))
  else{
   this.skyReflections=new SkyReflections(this.renderer)
   this.environment(this.skyReflections.prepare())
  }
 }
 async prepare({compile,progress,finalize}={}){
  const {renderer,scene,camera}=this.host||this
  const job=this.preparing={}
  const current=()=>this.preparing===job
  const gl=renderer.getContext()
  try{
   // Give input a turn after decoding and posing the exterior.
   await yieldToBrowser()
   if(!current()||gl.isContextLost())return false
   if(compile)compile()
   else renderer.compile(scene,camera)
   const [ready]=await Promise.all([readyPrograms(renderer,current,{progress,materials:this.materials}),finishReady()])
   if(ready&&current()&&!gl.isContextLost()&&finalize)await finalize(current)
   return ready&&current()&&!gl.isContextLost()
  }finally{if(current())this.preparing=null}
 }
 releaseResources(){
  this.house?.dispose();this.tailTag?.dispose();this.film?.dispose();this.rig?.dispose()
  this.pivot.children.forEach(dispose)
  this.paint?.dispose();this.engine?.dispose()
 }
 clear(){
  this.serial++
  this.preparing=null
  this.groundOffset=undefined
  this.inlets=null
  this.releaseResources()
  this.house=null;this.tailTag=null;this.film=null;this.rig=null;this.materials=null
  this.painted=false;this.hasPaint=false;this.lettered=false
  this.pivot.clear()
  this.engine=null;this.paint=null;this.body=null;this.fans=[];this.lights=[]
  this.renderer?.clear()
 }
 async load(f,id){
  this.clear()
  if(!id.key)throw Error('Aircraft model unavailable')
  const seq=this.serial
  if(id.detail){
   const {scene,parser}=await loader.loadAsync('/fleet/'+id.detail.path)
   if(seq!==this.serial){dispose(scene);return false}
   const info=parser.json.extras.livesfo
   const {span,L,H}=info.dims
   this.span=Math.max(span,L)
   if(id.paint&&!id.wrap)this.lettered=identifyAirframe(scene,info,f,deltaOperator(id))
   let inlets
   try{
    inlets=await separateEngines(scene,parser.json)
    if(seq===this.serial)await gearPanels(scene,parser,info)
   }
   catch(e){dispose(scene);throw e}
   if(seq!==this.serial){dispose(scene);return false}
   this.inlets=inlets
   const rig=new AirlinerRig(scene,info,!!id.paint)
   scene.position.set(0,-H*.394,-L/2)
   if(id.wrap){
    let kit
    try{kit=await makeWrap(scene,id,f.reg)}
    catch(e){rig.dispose();dispose(scene);throw e}
    if(seq!==this.serial){kit.dispose();rig.dispose();dispose(scene);return false}
    this.film=kit;this.lettered=kit.valid
   }
   this.groundOffset=-scene.position.y
   this.rig=rig;this.hasPaint=!!id.paint
   this.materials=this.rig.materials
   this.finish(scene,id,f)
   this.updateShadows()
   return true
  }
  const engineURL=id.engine?'/paint/'+id.key+'/'+id.paint+'-engine.webp':null
  const gearVersion=gearKits[id.key]
  const [{scene,parser},paint,engine,undercarriage]=await Promise.all([
   loader.loadAsync('/models/'+id.key+'.glb'),loadPaint(id,f).catch(()=>null),
   engineURL?imgLoader.loadAsync(engineURL).then(prepareTexture).catch(()=>null):null,
   gearVersion?loader.loadAsync('/mechanisms/gear/'+id.key+'.glb?v='+gearVersion).catch(()=>null):null
  ])
  if(seq!==this.serial){dispose(scene);if(undercarriage)dispose(undercarriage.scene);paint?.dispose();engine?.dispose();return false}
  this.lettered=!!paint?.userData.lettered
  this.paint=paint;this.engine=engine;this.hasPaint=!!paint
  const bounds=new T.Box3().setFromObject(scene,true),size=bounds.getSize(new T.Vector3())
  const center=bounds.getCenter(new T.Vector3())
  if(id.key==='a320')scene.scale.set(34.1/size.x,1,37.57/size.z)
  const machine=parser.json.extras?.mechanism
  if(machine)this.rig=new SurfaceRig(scene,id.key==='a320'?{...machine,airframe:'a320-fence',lights:a320Lights}:machine)
  else if(!parser.json.extras?.air3d)this.rig=archiveRig(scene,parser,id.key,undercarriage)
  if(undercarriage)dispose(undercarriage.scene)
  center.y=machine?.referenceCenterY??center.y-size.y*.152
  scene.position.copy(center).multiply(scene.scale).negate()
  // The animation rig can contain only hinges and fan pivots. For those
  // exteriors, measure the distance to the lowest point of the rest mesh.
  const height=this.rig?.meta?.dims?.H??parser.json.extras?.air3d?.dims?.H
  this.groundOffset=height>0?height*.394:(center.y-(this.rig?.meta.gearFloor??bounds.min.y))*scene.scale.y
  this.span=Math.max(size.z*scene.scale.z,size.x*scene.scale.x)
  this.updateShadows()
  const meta=parser.json.extras?.air3d
  if(meta){
   this.hasPaint=!!paint||!!(meta.profile&&(id.coat||canMark(f.reg)&&id.key!=='epic'))
   this.rig=new AirlinerRig(scene,meta,this.hasPaint)
   if(!paint&&!id.approx&&meta.stock&&!meta.profile){
    this.tailTag=sideNumber(id.key,f.reg,this.rig.materials)
    if(this.tailTag)this.hasPaint=this.rig.enabled=this.lettered=true
   }
   if(meta.profile&&this.hasPaint)this.lettered=profileFinish(this.rig,id.coat,f.reg)
   this.materials=this.rig.materials
   for(const m of this.materials)if(m.userData.painted){
    m.userData.stock=m.userData.original
    m.userData.original=paint
   }
   this.finish(scene,id,f)
   return true
  }
  this.cowl=id.key==='a320'&&paint?(id.paint==='DAL'?0x0e2b55:cowlColor(paint.image)):0xd7e3ed
  if(/^a(19|20|21)n$/.test(id.key)&&paint)this.cowl=({JBU:0x103874,DLH:0x20324d,THY:0xedf6fc,EZY:0xf16a10,ACA:0x12141d,VLG:0xe6e8ea,CEB:0xeadc1f,DAL:0x0d2b59})[id.paint]??0xd3dce6
  const materials=new Set()
  let windscreen
  scene.traverse(n=>{
   if(!n.isMesh)return
   n.castShadow=true;n.receiveShadow=true
   if(n.name.startsWith('Rotor'))this.fans.push(n)
   if(id.key==='a320'&&n.material.name==='3DA.Windscreen'){
    if(!windscreen){
     // The solid backing occludes the unmodelled cockpit. Coat reflections
     // change with angle and sun, as on laminated exterior glazing.
     windscreen=new T.MeshPhysicalMaterial({
      name:n.material.name,color:n.material.color,metalness:.18,roughness:.146,
      clearcoat:.29,clearcoatRoughness:.065,iridescence:.19,iridescenceIOR:1.42,
      iridescenceThicknessMinimum:220,iridescenceThicknessMaximum:385
     })
     n.material.dispose()
    }
    n.material=windscreen
   }
   const m=n.material
   if(materials.has(m))return
   materials.add(m)
   m.side=T.DoubleSide
   if(m.map)m.map.anisotropy=10
   if(m.name.startsWith('3DA.Fan cowl')||m.userData.channel==='cowl')m.userData.cowl=true
   if(m.userData.channel==='engine')m.userData.original=m.map
   if(m.name==='3DA.Cabin glazing'){
    m.emissive.set(0xffdaae);m.emissiveIntensity=0
    this.lights.push(m)
   }
   if(/^3DA\.(Port light|Starboard light|Lens)/.test(m.name)){
    m.emissive.copy(m.color);m.emissiveIntensity=.9
    this.lights.push(m)
   }
   if(id.key==='a320'&&m.name==='Airframe zone 012'){
    if(id.paint==='DAL'||id.wrap)m.userData.panels={value:1}
    m.userData.skin320=id.paint==='DAL'
   }
   if(m.userData.paint){m.userData.original=m.map;m.userData.initial=m.color.clone();m.roughness=.3;m.metalness=.105}
   if(/(nozzle|aluminum|chrome|steel|metal)/i.test(m.name)){m.metalness=.78;m.roughness=.3;if(!m.map)m.color.set(0xa6acb4)}
   if(/(glass|window|windshield)/i.test(m.name)&&!m.name.startsWith('3DA.Window')){m.color.set(0x152536);m.metalness=.42;m.roughness=.17}
   if(/intakeinterior/i.test(m.name)){m.color.set(0x2d353d);m.roughness=.7}
  })
  if(id.wrap){
   let kit
   try{kit=await makeWrap(scene,id,f.reg)}
   catch(e){dispose(scene);throw e}
   if(seq!==this.serial){kit.dispose();dispose(scene);return false}
   this.film=kit;this.lettered=kit.valid;this.hasPaint=true
  }
  this.materials=materials
  this.finish(scene,id,f)
  return true
 }
 finish(scene,id,f){
  // Keep the data match separate from the illustrated 3DAir finish. A
  // missing operator must remain a missing paint in the request history.
  if(id.house||!id.plain&&(id.paint===null||id.paint&&!this.hasPaint)){
   this.house=housePaint(scene,id,f.reg)
   if(this.house){
    this.hasPaint=true
    this.lettered||=this.house.valid
   }
  }
  this.body=scene
  this.pivot.add(scene)
  this.toggle(true)
  aircraftFinish(this.materials)
 }
 updateShadows(){
  if(this.host)return
  const w=this.span*.64
  Object.assign(this.sun.shadow.camera,{left:-w,right:w,top:w,bottom:-w})
  this.sun.shadow.camera.updateProjectionMatrix()
 }
 toggle(airline){
  this.house?.toggle(airline)
  if(this.tailTag)this.tailTag.on.value=+!!airline
  if(this.film){
   this.painted=!!airline
   this.film.on.value=+this.painted
   this.rig?.toggle?.(airline)
   for(const m of this.materials)if(m.userData.panels)m.userData.panels.value=+this.painted
   return
  }
  if(this.rig?.toggle){
   this.rig.toggle(airline)
   this.painted=this.rig.painted||!!(this.house&&airline)
   return
  }
  this.painted=!!(airline&&this.paint)
  for(const m of this.materials||[])if(m.userData.channel==='engine'){
   m.map=(this.painted&&this.engine)||m.userData.original
   m.needsUpdate=true
  }else if(m.userData.cowl){m.color.set(this.painted?this.cowl:0xcad3de)}else if(m.userData.paint){
   if(m.userData.panels)m.userData.panels.value=+this.painted
   m.map=this.painted?this.paint:m.userData.original
   if(this.painted)m.color.set(0xffffff)
   else m.color.copy(m.userData.initial)
   m.needsUpdate=true
  }
  if(this.house)this.painted=!!airline
 }
 resize(w,h,dpr){
  this.renderer.setPixelRatio(dpr);this.renderer.setSize(w,h,false)
  this.camera.aspect=w/h;this.camera.updateProjectionMatrix()
 }
 illuminate(sun,clock=performance.now()){
  const {x,y,z,day,warm,strength,shade}=sun
  this.day=day
  this.sun.position.set(x,z,-y).multiplyScalar(96)
  this.sun.intensity=(1-.84*shade)*strength*(2.85-.92*warm)
  this.sun.color.copy(this.coolWhite).lerp(this.warmWhite,warm)
  if(Number.isFinite(sun.height)&&!this.fixedProbe){
   this.skyReflections??=new SkyReflections(this.renderer)
   const next=this.skyReflections.render(sun)
   if(next)this.environment(next)
  }
  this.scene.environmentIntensity=.087+.648*day
  this.hemisphere.color.copy(this.nightBlue).lerp(this.skyBlue,day)
  this.hemisphere.groundColor.copy(this.nightEarth).lerp(this.earthTint,day)
  this.hemisphere.intensity=.37+.22*day+.24*shade
  this.renderer.toneMappingExposure=1.04+.26*(1-day)
  this.flash(day,clock)
 }
 flash(day,clock){
  const now=clock%1240
  for(const light of this.lights){
   if(light.name==='3DA.Cabin glazing'){light.emissiveIntensity=(1-day)*.46;continue}
   const white=light.name.includes('Lens')
   light.emissiveIntensity=white?(now<45||now>117&&now<158?3.5:0):.45+.85*(1-day)
  }
 }
 // The point is expressed in the aircraft frame. The orbit stays outside
 // the bounding volume even when magnification brings a fastener into view.
 pick(x,y){
  if(!this.body)return null
  const picker=new T.Raycaster()
  picker.setFromCamera(new T.Vector2(x,y),this.camera)
  const hit=picker.intersectObject(this.body,true).find(h=>{
   if(!h.object.isMesh||h.object.material.userData.decal)return false
   for(let p=h.object;p;p=p.parent)if(!p.visible)return false
   return true
  })
  return hit?this.pivot.worldToLocal(hit.point.clone()):null
 }
 align(f){
  this.pivot.rotation.set(clamp(Math.atan2(f.rate*.00508,Math.max(1,f.gs)*.514444),-.18,.18),-f.heading*toRad,-clamp(f.roll||0,-60,60)*toRad,'YXZ')
 }
 draw(f,offset,fov,agl,aim,clock=performance.now()){
  this.animate(f,agl,clock,this.day??1)
  this.render(offset,fov,aim)
 }
 render(offset,fov,aim){
  if(!this.env)this.environment(skyMap(this.renderer))
  this.camera.fov=fov;this.camera.updateProjectionMatrix()
  this.camera.position.copy(offset)
  if(aim)this.camera.lookAt(aim)
  else this.camera.lookAt(0,0,0)
  this.renderer.render(this.scene,this.camera)
 }
 animate(f,agl,clock,day,manual){
  this.align(f)
  if(this.rig)this.rig.animate(f,agl,clock,day,manual)
  const angle=manual?manual.phase:(clock*.032)%(Math.PI*2)
  for(const n of this.fans)n.rotation.z=angle
 }
}
