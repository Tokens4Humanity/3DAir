import * as T from 'three'
import {drawKit,artworkFor,markable} from './schemes.js'

// Stations are measured in metres, relative to each centered exterior.
// length, lateral center, passenger window height, hull half-width,
// fin peak, engine center Z, engine center Y, nacelle diameter, wing tip X.
const dimensions={
 A320:[37.57,0,-.183,2.4,7.2,-5.75,-2.69,2.27,16.75],
 A20N:[37.57,0,-.131,2.4,7.222,-5.43,-2.7,2.5,16.8],
 A321:[44.51,0,-.137,2.4,7.228,-5.42,-2.7,2.37,16.8],
 A21N:[44.51,0,-.137,2.4,7.228,-4.58,-2.68,2.66,16.8],
 B737:[34.932,-.577,2.235,2.35,11.263,-4.56,.18,2.15,16.7],
 B738:[39.42,-.017,-1.23,2.45,7.62,-4.75,-3.52,2.08,16.66],
 B38M:[39.47,0,-1.09,2.42,7.46,-5.1,-3.32,2.42,16.78],
 B748:[76.2325,0,.9,3.8,11.88,-8.7,-4.6,3.52,33.6],
 E170:[29.803,0,-.10,1.79,6.168,-3.93,-2.36,1.65,12.6],
 E190:[35.826,0,-.35,1.82,6.66,-4.75,-2.64,1.84,13.8],
 E295:[41.6,0,-.05,1.98,6.39,-5.65,-2.38,2.36,16.7],
 B788:[56.7225,0,-.65,4.1,10.38,-7.2,-4.03,3.7,29.3],
 B789:[62.8125,0,-.60,4.1,10.44,-7.2,-4.03,3.7,29.3]
}
const imageLoader=new T.ImageLoader()
async function images(list,prefix){
 return Object.fromEntries(await Promise.all(list.map(async key=>[key,await imageLoader.loadAsync(prefix+key+'.webp')])))
}
function primer(m,type){
 const name=m.name
 if(m.userData.fanPart||m.userData.glaze||m.userData.cabin)return
 if(type==='A320'){
  if(name==='Airframe zone 012'||name==='Airframe zone 007')return 'original'
  if(m.userData.cowl)return 'solid'
 }
 if(type==='A321'&&name==='tex_surface')return 'solid'
 if((type==='E170'||type==='E190')&&m.userData.paint)return 'original'
 if(type==='B737'&&/^DefaultWhite_00[13]$|^DefaultWhite_024$/.test(name))return 'original'
 if(type==='E295'&&/^(Fuselage paint|Tail paint and markings|Gloss painted composite)$/.test(name))return 'solid'
 if(!m.userData.painted)return
 if(/^[A-Z]{3}_surface$/.test(name)&&type[0]==='A')return type==='A20N'?'a20n':'a321'
 if(type==='B738'&&name==='DAL_')return 'b738'
 if(type==='B38M'){
  if(/nacelles/.test(name))return 'leap'
  if(name==='737-9_surface')return 'b38m'
  if(/wingtips/.test(name))return 'solid'
 }
 if(type==='B748'&&name==='KAL-cargo_surface')return 'solid'
 if(type==='B788'||type==='B789')return 'b78'
 if(/^texneo_surface|nacelle/.test(name))return 'solid'
}
// One projected texture supplies independently readable left and right sides.
// Bake the unposed aircraft-space position once, so the paint travels with
// animated parts. Classify just the exterior. Steel and glazing stay intact.
function applyPositions(n,type,layout,shape){
 const {length,cx,windowY,width,engineZ,engineY,diam,tip}=layout
 const p=n.geometry.attributes.position
 const pos=new Float32Array(p.count*4)
 const pt=new T.Vector3(),name=n.material.name
 for(let i=0;i<p.count;i++){
  pt.fromBufferAttribute(p,i).applyMatrix4(n.matrixWorld)
  const x=pt.x-cx,y=pt.y,z=pt.z,lateral=Math.abs(x)
  let kind=0
  if(lateral<width)kind=1
  if(lateral>width&&lateral<width*3.55&&Math.abs(z-engineZ)<diam*1.1&&Math.abs(y-engineY)<diam*.59&&type!=='B748')kind=2
  if(lateral>tip&&!/^B78/.test(type))kind=3
  if(/wingtips|texneo_surface|^tex_surface$/.test(name))kind=3
  if(n.material.userData.cowl||/nacelle/.test(name))kind=2
  if(type==='E295'&&name==='Gloss painted composite'&&kind!==2)kind=0
  const idx=4*i
  if(kind===2){
   pos[idx]=.17+(z-engineZ)/diam*.115
   pos[idx+1]=(.014+((engineY-y)/diam+.6)*.115)/shape
  }else if(kind===3){
   pos[idx]=.366
   pos[idx+1]=.04/shape
  }else{
   pos[idx]=z/length+.5
   pos[idx+1]=(.275+(windowY-y)/length)/shape
  }
  pos[idx+2]=x
  pos[idx+3]=kind?1:0
 }
 n.geometry.setAttribute('airSkin',new T.BufferAttribute(pos,4))
}
function texture(img,old){
 const next=new T.Texture(img)
 next.flipY=false;next.colorSpace=T.SRGBColorSpace;next.anisotropy=12
 if(old){
  for(const key of ['offset','repeat','center','matrix'])next[key].copy(old[key])
  for(const key of ['channel','rotation','wrapS','wrapT','matrixAutoUpdate'])next[key]=old[key]
 }
 next.needsUpdate=true
 return next
}
export async function makeWrap(body,id,reg){
 const [length,cx,windowY,width,peak,engineZ,engineY,diam,tip]=dimensions[id.type]
 const layout={length,cx,windowY,width,peak,engineZ,engineY,diam,tip,type:id.type}
 const layers=new Map(),templates=new Set()
 body.traverse(n=>{
  if(!n.isMesh)return
  const key=primer(n.material,id.type)
  if(!key)return
  layers.set(n,key)
  if(!['original','solid'].includes(key))templates.add(key)
 })
 if(!layers.size)throw Error('Missing exterior surfaces on '+id.type)
 const [art,stock]=await Promise.all([images(artworkFor(id.wrap),'/marks/'),images([...templates],'/materials/kits/')])
 const shape=.422
 const valid=markable(reg)
 const painted=drawKit(art,id.wrap,layout,valid?reg:'',shape)
 const map=new T.CanvasTexture(painted)
 map.flipY=false;map.colorSpace=T.SRGBColorSpace;map.anisotropy=16
 const film={on:{value:1},art:{value:map},valid,dispose:()=>map.dispose()}
 const updated=new Set(),replacement=new Map()
 body.updateWorldMatrix(true,true)
 for(const [n,key] of layers){
  const m=n.material
  applyPositions(n,id.type,layout,shape)
  if(updated.has(m))continue
  updated.add(m)
  if(key!=='original'){
   const prev=m.map
   if(!replacement.has(prev))replacement.set(prev,stock[key]?texture(stock[key],prev):null)
   m.map=replacement.get(prev)
   m.userData.original=m.map
   prev?.dispose()
  }
  m.userData.film=film
  m.color.set(0xffffff)
  m.roughness=.305;m.metalness=.115
  m.needsUpdate=true
 }
 return film
}
export const filmFragment=`
 if (vAirSkin.w>.5) {
  vec2 paintUv=vec2(vAirSkin.x,(clamp(vAirSkin.y,.001,.999)+step(0.,vAirSkin.z))*.5);
  vec3 pigment=texture2D(airPaint,paintUv).rgb;
  vec3 dye=mix(vec3(.864,.89,.921),pigment,airPaintOn);
  diffuseColor.rgb*=dye;
 }
`
