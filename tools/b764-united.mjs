// United 767-400ER. Run after extra-legacy.mjs and before kit-index.py.
// The GPL 767 repaint has compatible fin, nacelle and belly islands, but its
// shorter fuselage has different exit, pane and title positions. Measurements
// below are in 2048 px atlas coordinates, checked on this GLB in Blender 5.2.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import fs from 'node:fs/promises'
import {NodeIO} from '@gltf-transform/core'
import sharp from 'sharp'
import {extendGlazing,cylinderNormals,windowFinish} from './b764-glazing.mjs'

const name='public/models/b764.glb',catalog='public/data/catalog.json'
const lib=JSON.parse(await fs.readFile(catalog))
const io=new NodeIO()
const sha=data=>createHash('sha256').update(data).digest('hex')
const upstream='naviat-dev/FG-Liveries'
const revision='eae9eaf1d079afd4a558ad115209d25cf9346205'
const source='767/UAL7.png'
const input=await fs.readFile('.local/livesfo/library/sfo-aircraft-library/assets/airliners/preparation/naviat-liveries/upstream/'+source)
assert.equal(sha(input),'d03e4fb5679d0d87c8972c1c3f15eba045976ab43c7e5dac4066eb37faefd8b1')
const delta=await fs.readFile('.local/fg-767/Models/Liveries/767-400ER/DAL.png')
assert.equal(sha(delta),'d3bdc56e2176410c5bca9d1596856ee583c373a5a980afeb253b967023e7d76c')
const model=await fs.readFile(name)
const doc=await io.readBinary(model),root=doc.getRoot()
const mesh=root.listNodes().find(n=>n.getName()==='rootNode').getMesh()
const find=name=>mesh.listPrimitives().find(p=>p.getMaterial().getName()===name)
if(!find('3DA.Cabin glazing')){
 const silver=mesh.listPrimitives().filter(p=>p.getMaterial().getName()==='_Silver__009')
 const skin=silver.find(p=>p.getIndices().getCount()===2562)
 const windscreen=silver.find(p=>p.getIndices().getCount()===36&&p.getAttribute('POSITION').getMax([])[2]<-24)
 assert.ok(skin&&windscreen,'Recheck 767-400ER mesh stations before repacking')
 const positions=skin.getAttribute('POSITION')
 const idx=skin.getIndices().getArray(),glass=[],other=[]
 // The untextured silver part also contains belly fittings and antennae.
 for(let i=0;i<idx.length;i+=3){
  const tri=idx.subarray(i,i+3)
  const pane=tri.every(j=>{
   const [x,y]=positions.getElement(j,[])
   return Math.abs(x)>2.25&&y>=4.10&&y<4.66
  })
  const group=pane?glass:other
  group.push(...tri)
 }
 assert.equal(glass.length,2265)
 const material=label=>doc.createMaterial(label).setBaseColorFactor([.012,.025,.048,1])
  .setRoughnessFactor(.19).setMetallicFactor(.34).setDoubleSided(true)
 windscreen.setMaterial(material('B764 windshield glass'))
 const windows=doc.createPrimitive().setMaterial(material('3DA.Cabin glazing'))
 for(const attr of skin.listSemantics())windows.setAttribute(attr,skin.getAttribute(attr))
 windows.setIndices(skin.getIndices().clone().setArray(new idx.constructor(glass)))
 skin.getIndices().setArray(new idx.constructor(other))
 mesh.addPrimitive(windows)
}
const panes=find('3DA.Cabin glazing')
if(panes.getIndices().getCount()===2265){
 const shell=mesh.listPrimitives().find(p=>p.getIndices().getCount()===13758&&p.getMaterial().getName()==='_Silver__006')
 assert.ok(shell,'Recheck 767-400ER fuselage before cutting the windows')
 extendGlazing(shell,panes)
}
assert.equal(panes.getIndices().getCount(),3996)
assert.equal(find('B764 windshield glass').getIndices().getCount(),36)
const record=lib.aircraft.b764
record.triangles=root.listMeshes().flatMap(m=>m.listPrimitives()).reduce((n,p)=>n+p.getIndices().getCount()/3,0)
record.glazing={panes:6,cabin:114,source:'92 original cabin panes plus 22 fitted to the fuselage. Approximate common layout for the 767-400ER.'}
const verts=panes.getAttribute('POSITION')
const stations=[[],[]]
for(const j of new Set(panes.getIndices().getArray())){
 const [x,,z]=verts.getElement(j,[])
 stations[+(x>0)].push(z)
}
function centers(values){
 const bins=[]
 for(const z of values.sort((a,b)=>a-b)){
  if(!bins.length||z-bins.at(-1).at(-1)>.201)bins.push([z])
  else bins.at(-1).push(z)
 }
 assert.equal(bins.length,57)
 return bins.map(b=>(b[0]+b.at(-1))*.5)
}
const rows=stations.map(centers)
const skin=mesh.listPrimitives().find(p=>p.getIndices().getCount()===16329)
if(!panes.getAttribute('TEXCOORD_0')){
 cylinderNormals(skin)
 cylinderNormals(panes)
 await windowFinish(doc,panes,rows)
 await fs.writeFile(name,await io.writeBinary(doc))
}
record.bytes=(await fs.stat(name)).size

// Trace the two blue waves at the native fuselage stations. The source
// has a hard one-pixel step at every change in height. Use a smooth
// interpolant for the 4K line, retaining the separate port/starboard UVs.
const waves=[
 [215,210,205,201,198,195,192,190,188,187,185,184,183,182,182,183,184,185,187,188,190,191,192,194,195,197,198,199,200,201,202,202,202,200,197,193,189,184,178,173,167,161,154,147,139,132,125,114,104,94],
 [214,209,204,200,196,193,191,189,187,185,183,182,181,180,180,181,182,183,185,186,187,189,190,192,193,194,196,197,198,199,200,200,201,199,196,192,187,182,177,172,166,159,153,146,139,131,124,113,104,94]
]
function trace(side,u){
 const row=waves[side],t=(u-80)/40,j=Math.floor(t),x=t-j
 const a=row[Math.max(0,j-1)],b=row[j],c=row[j+1],d=row[Math.min(j+2,row.length-1)]
 return .5+side*280+b+.5*x*(c-a+x*(2*a-5*b+4*c-d+x*(3*(b-c)+d-a)))
}
function details(side){
 const path=[]
 for(let u=88;u<=2010;u+=2)path.push((side?2046-u:u)+','+trace(side,u).toFixed(2))
 return `<path fill="none" stroke="#0a2141" stroke-width="5.6" d="M${path.join('L')}"/>
 <text x="${side?1924:122}" y="${side?429:152}" text-anchor="middle" fill="#143a80" font-family="Arial,sans-serif" font-size="4.25" font-weight="600">Connecting people. Uniting the world.</text>`
}

// Preserve the source's fuselage contours, service panels, stripe, tail
// globe and engine artwork. Clear the donor glazing, two overwing hatches,
// old ship numbers and registration before putting the new stations in.
async function prepare(image,boxes){
 const {data:rgb,info}=await sharp(image).removeAlpha().raw().toBuffer({resolveWithObject:true})
 assert.deepEqual([info.width,info.height,info.channels],[2048,2048,3])
 const cleaned=Buffer.from(rgb)
 function clearBand(l,t,r,b){
  for(let y=t;y<=b;y++)for(let x=l;x<=r;x++){
   const w=(y-t+1)/(b-t+2)
   for(let k=0;k<3;k++){
    const off=x*3+k
    cleaned[6144*y+off]=Math.round(rgb[6144*(t-1)+off]*(1-w)+rgb[6144*(b+1)+off]*w)
   }
  }
 }
 for(const box of boxes)clearBand(...box)
 if(image===input)for(let side=0;side<2;side++)for(let u=88;u<=2010;u++){
  const x=side?2046-u:u,y=Math.round(trace(side,u)-.5)
  clearBand(x,y-5,x,y+5)
 }
 return sharp(cleaned,{raw:{width:2048,height:2048,channels:3}})
  .resize(4096,4096,{kernel:sharp.kernel.lanczos3}).png().toBuffer()
}

// Redraw the United 2019 title across the airframe's own openings. The
// second door falls between different letters on the two sides.
const letters={
 U:'M0 0H19V51Q19 68 42 68Q65 68 65 51V0H84V51Q84 85 42 85Q0 85 0 51Z',
 N:'M0 84V0H20L65 54V0H84V84H66L19 28V84Z',
 I:'M0 0H19V84H0Z',
 T:'M0 0H84V17H52V84H32V17H0Z',
 E:'M0 0H78V17H19V33H71V49H19V67H79V84H0Z',
 D:'M0 0H39Q84 0 84 42Q84 84 39 84H0ZM19 17V67H38Q64 67 64 42Q64 17 38 17Z'
}
const door=(x,s=1)=>`<g transform="translate(${x},-30) scale(${s},1)">
 <rect x="-15" y="0" width="30" height="67" rx="4" fill="#f3f4f4" stroke="#7f838b" stroke-width=".92"/>
 <path d="M-14 62H14V66H-14Z" fill="#828388"/>
 <path d="M-14 6H14M-14 59H14" stroke="#b6bbc3" stroke-width=".45"/>
 <circle cy="25" r="2.64" fill="#b9bdbe"/><circle cy="25" r="1.86" fill="#203044"/>
 <path d="M-4 34H5V36H-4Z" fill="#94999e"/><path d="M-2 31H3" stroke="#cf4a4b" stroke-width=".8"/>
 <path d="M-11 47h5m-5 1h5m-5 1h4" stroke="#a9acb4" stroke-width=".5"/>
</g>`
function body(side,op){
 const row=side?398.7:119.3
 const second=side?1411:636
 const xs=side?[1324,1434,1516,1556,1641,1720]:[272,354,439,478,561,656]
 const title=[...'UNITED'].map((k,i)=>`<path fill-rule="evenodd" transform="translate(${xs[i]} -45) scale(.73 .69)" d="${letters[k]}"/>`).join('')
 const rims=rows[side].map(z=>{
  const x=side?1119.7-32.83*z:926.7+32.83*z
  return `<rect x="${x-6.57}" y="-9.5" width="13.14" height="19" rx="5.6" stroke="#90969e" fill="none" stroke-width=".8"/>`
 }).join('')
 const flag=op==='DAL'?(side?626:1397):(side?510:1513)
 return `<g transform="translate(0 ${row})">
  <g fill="#093692">${op==='UAL'?title:''}</g>
  ${rims}${door(second,.86)}${door(side?901:1145,.83)}
  <g transform="translate(${flag},-27) scale(${side?-1:1},1)">
   <rect width="22" height="12" fill="white"/>
   ${Array.from({length:7},(_,i)=>`<rect y="${i*1.846}" width="22" height=".923" fill="#a6233f"/>`).join('')}
   <rect width="9.3" height="6.46" fill="#293d72"/>
   ${Array.from({length:4},(_,i)=>`<path d="M.8 ${.9+i*1.5}h8" stroke="white" stroke-width=".52" stroke-dasharray=".49 1.1"/>`).join('')}
  </g>
 </g>`
}
async function writeKit(op,image,boxes){
 const base=await prepare(image,boxes)
 const wave=op==='UAL'?details(0)+details(1):''
 const svg=Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="4096" height="1056" viewBox="0 0 2048 528">${wave}${body(0,op)}${body(1,op)}</svg>`)
 const output='public/paint/b764/'+op+'.webp'
 await sharp(base).composite([{input:svg,left:0,top:0}]).webp({quality:98,effort:5,smartSubsample:true}).toFile(output)
 console.log('767-400ER',op,(await fs.stat(output)).size,'paint bytes')
}
await fs.mkdir('public/paint/b764',{recursive:true})
await writeKit('UAL',input,[[253,57,1564,142],[1626,68,1658,90],[482,338,1794,421],[392,346,413,369],[78,145,164,155],[1880,422,1967,433]])
await writeKit('DAL',delta,[[280,92,1393,140],[1394,75,1535,140],[521,353,636,418],[637,372,1778,418]])
lib.sources[upstream]=revision
lib.repositories[upstream]='https://github.com/'+upstream
lib.paint.b764.UAL={source:upstream,path:source,width:4096,height:4096,retarget:true,
 description:'United Airlines · Evo-Blue',license:'GPL-2.0',changes:'Adapted to the 767-400ER exits, physical windows and titles. Browser applies the reported registration.'}
Object.assign(lib.paint.b764.DAL,{width:4096,height:4096,changes:'Replaced printed window row and overwing hatches with physical glazing and 767-400ER doors. Browser applies the reported registration.'})
await fs.writeFile(catalog,JSON.stringify(lib))
console.log('767-400ER',record.bytes,'airframe bytes,',record.triangles,'triangles')

