// Measure pivots in aircraft coordinates on the archived FR24 conversions.
// Group by actual moving part (a single disk can have several materials and
// intervening parent nodes). Do not animate an intake, cowl or solid wing.
import fs from 'node:fs/promises'
import {NodeIO} from '@gltf-transform/core'
import {Box3,Matrix4,Vector3} from 'three'
import assert from 'node:assert/strict'
const io=new NodeIO()
const fittings={}
const vec=p=>p.toArray().map(n=>+n.toFixed(5))
const mean=(a,key)=>a.reduce((s,p)=>s+p[key],0)/a.length
const sources=[
 ['a318 a319 a321',2,/^(?:blades|fanWheel|cone2?)(?:_\d+)?$/],
 ['a332',2,/^fan(?:_cone)?[01]$/],
 ['a343',4,/^(?:Blades|Cone(?:Spiral)?)(?:_\d+)?$/],
 ['a346',4,/^fan(?:spin)?[1-4]$/],
 ['a359',2,/^(?:cone|fan2?)_eng[12]$/],
 ['a380',4,/^(?:FanBack|FanRootH|fan|nosecone)(?:_\d+)?$/],
 ['an225',6,/^Engine-..-Fan$/],
 ['atr42',2,/^Prop(?:Hold)?[12]$/],
 ['b738',2,/^fan2?$/],
 ['b744',4,/^(?:Blades|Cone)(?:_\d+)?$/],
 ['b752',2,/^turbofan_[12]$/],
 ['b763',2,/^[LR]diskFan(?:_\d+)?$/],
 ['b772 b773',2,/^[LR]fan(?:_\d+)?$/],
 ['b788',2,/^eng[12]fanb?$/],
 ['beluga',2,/^eng[12]Fan$/],
 ['citation',2,/^[LR]Engine_fan(?:Fast|Medium|Slow)$/],
 ['crj700 crj900',2,/^(?:Blades|Cone)(?:_\d+)?$/],
 ['cs100 cs300',2,/^(?:fan|spinner)[LR]$/],
 ['e170 e190',2,/^fan_[lr]$/],
 ['q400',2,/^prop[LR]$/],
 ['pa28',1,/^prop(?:disc|blur)$/],
 ['heli',1,/^blade[1-4][a-d]?$|^rotorcap$/]
]
// Each expression is one hinge per side. Inboard and outboard panels use
// their own measured sweep. Exclude leading-edge devices and spoilers.
const flaps={
 a321:[/^Flap[LR]1$/,/^Flap[LR]2$/],
 a332:[/^flap_inner\d/,/^flap_outer\d/],
 a343:[/^Flap[LR]1$/,/^Flap[LR]2$/],
 a346:[/^flap(?:l2|r1)$/,/^group_00[76]$/],
 a359:[/^flap[23]$/,/^flap[14]$/],
 a380:[/^flap0[34]$/,/^flap0[25]$/,/^flap0[16]$/],
 an225:[1,2,3,4].map(i=>new RegExp('^[LR]-Flap-(?:Cover-)?'+i+'$')),
 atr42:[/^Flap[23]$/,/^Flap[14]$/],
 b738:[/^(?:rh)?(?:aft)?flapI_B$/,/^(?:rh)?(?:aft)?flapO_B$/],
 b744:[/^flap_(?:left|right)_inner_/,/^flap_(?:left|right)_outer_/],
 b752:[/^Flap[2367]$/,/^Flap[1458]$/],
 b763:[/^flap[lr]$/,/^flap_ext_[LR]$/],
 b772:[/^[LR]flap[12]$/,/^[LR]flap4$/],
 b773:[/^[LR]flap[12](?:_\d+)?$/],
 b788:[/^[lr]hibflapa?$/,/^[lr]hobflap[ab]$/],
 citation:[/^[LR]Hflap$/],
 crj700:[/^Flap[LR]1$/,/^Flap[LR]2$/],
 e170:[/^flap_[lr]_1$/,/^flap_(?:l_00[03]|r_(?:001|2))$/]
}
flaps.crj900=flaps.crj700;flaps.e190=flaps.e170
// Only the moving aft sections of the track housings. Keep the forward
// pylons and the fixed fairings bolted to the wing. Index by panel, then
// by physical side (several conversions reversed the names).
const supports={
 a321:[/^Fairing[LR]1$/,/^Fairing[LR][23]$/],
 a332:[/^flap_inner_support/,/^flap_outer_support/],
 a343:[/^Fairing[LR]1$/,/^Fairing[LR][234]$/],
 a346:[null,/^flap(?:l1|r2)_001$/],
 a359:[/^flap[78]$/,/^flap(?:5|6|9|10)$/],
 a380:[/^FTF_M0[56]$/,/^FTF_M0[3478]$/,/^FTF_M0(?:1|2|9|10)$/],
 an225:[[1,2],[3,4],[5,6],[7,8]].map(([a,b])=>new RegExp('^[LR]W-Flap-Br['+a+b+']R$')),
 b738:[/^fairing[34]$/,/^fairing[1256]$/],
 b744:[/^flap_(?:left|right)_h_[12]$/,/^flap_(?:left|right)_h_[34]$/],
 b752:[/^FlapTk[36]$/,/^FlapTk[1278]$/],
 b763:[/^[LR]gomoWingInt$/,/^RgomoWing[0-3]b$/],
 b788:[/^[lr]hibfairing$/,/^[lr]h(?:m|ob)fairing$/],
 e170:[/^flap_(?:l_004|r_003)$/,/^flap_(?:l_00[15]|r_00[04])$/]
}
// The two left-hand housing names are exchanged on the longer fuselage.
supports.e190=[/^flap_(?:l_005|r_003)$/,/^flap_(?:l_00[14]|r_00[04])$/]
function hinge(points){
 // Find the supporting line of the swept leading edge in plan view.
 // The best line maximizes the forward contact across the whole span.
 const box=new Box3().setFromPoints(points)
 const {x:cx}=box.getCenter(new Vector3())
 const width=box.max.x-box.min.x
 let z=-Infinity,slope
 for(let step=-170;step<=170;step++){
  let front=Infinity
  const s=step*.005
  for(const p of points)front=Math.min(front,p.z-s*(p.x-cx))
  if(front>z){z=front;slope=s}
 }
 const at=p=>p.z-slope*(p.x-cx)-z
 const chord=Math.max(...points.map(at))
 const nose=points.filter(p=>at(p)<.12*chord)
 const ym=mean(nose,'y'),xm=mean(nose,'x')
 const v=nose.reduce((s,p)=>s+(p.x-xm)**2,0)
 const bank=nose.reduce((s,p)=>s+(p.x-xm)*(p.y-ym),0)/v
 const p=new Vector3(cx,ym+(cx-xm)*bank,z+chord*.033)
 assert(width>1&&Number.isFinite(bank)&&Math.abs(bank)<.45,'Invalid axis '+[width,bank])
 return {t:'r',c:'flaps',p:vec(p),a:[1,+bank.toFixed(5),+slope.toFixed(5)],f:33}
}
for(const [keys,count,blades] of sources)for(const key of keys.split(' ')){
 const bytes=await fs.readFile('public/models/'+key+'.glb')
 const doc=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)))
 const nodes=(await io.readBinary(bytes)).getRoot().listNodes()
 const data={count:nodes.length,motions:[],parts:{}}
 const mesh=[]
 for(const [index,n] of nodes.entries()){
  if(!n.getMesh()||!n.getMesh().listPrimitives().some(p=>p.getMode()===4))continue
  const id=n.getName(),parent=n.getParentNode()?.getName()
  assert.equal(doc.nodes[index].name||'',id)
  const match=re=>re&&(re.test(id)||re.test(parent))
  if(!match(blades)&&!flaps[key]?.some(match)&&!supports[key]?.some(match)&&!(key==='heli'&&id==='Tblade'))continue
  const pts=[],matrix=new Matrix4().fromArray(n.getWorldMatrix())
  for(const prim of n.getMesh().listPrimitives()){
   const pos=prim.getAttribute('POSITION')
   for(let j=0;j<pos.getCount();j++)pts.push(new Vector3().fromArray(pos.getElement(j,[])).applyMatrix4(matrix))
  }
  const b=new Box3().setFromPoints(pts)
  mesh.push({index,id,parent,pts,match,center:b.getCenter(new Vector3()),size:b.getSize(new Vector3())})
 }
 function add(assembly,motion){
  assert(assembly.length)
  const i=data.motions.push(motion)-1
  for(const n of assembly){
   assert(!data.parts[n.index],key+' repeated: '+n.id)
   data.parts[n.index]=[i,n.id]
  }
 }
 if(key==='heli'){
  const group=mesh.filter(n=>n.match(blades))
  const center=group.filter(n=>/^blade[1-4]$/.test(n.id)).map(n=>n.center)
  const tail=mesh.find(n=>n.id==='Tblade')
  add(group,{t:'s',c:'fans',p:vec(new Vector3(...['x','y','z'].map(k=>mean(center,k)))),a:[0,1,0]})
  add([tail],{t:'s',c:'fans',p:vec(tail.center),a:[1,0,0],d:3})
 }else{
  const engines=[]
  for(const n of mesh.filter(n=>n.match(blades)).sort((a,b)=>a.center.x-b.center.x)){
   if(!engines.length||n.center.x-engines.at(-1)[0].center.x>.6)engines.push([])
   engines.at(-1).push(n)
  }
  assert.equal(engines.length,count,key)
  for(const group of engines){
   // Take the centre of the physical blade ring, not an offset cone,
   // gear casing, overlay, or exported transform of a mirrored engine.
   const ring=group.filter(n=>!/cone|spinner|root|hold|spin/i.test(n.id+n.parent))
   const blades=ring.length?ring:group
   const disk=blades.reduce((a,b)=>a.size.x>=b.size.x?a:b)
   const p=disk.center.clone()
   assert(disk.size.x>.4&&disk.size.x<4.2&&disk.size.y>.45,key+' '+disk.id)
   add(group,{t:'s',c:'fans',p:vec(p),a:[0,0,-1]})
  }
 }
 const wings=flaps[key]||[]
 for(const [index,re] of wings.entries())for(const side of [-1,1]){
  const group=mesh.filter(n=>n.match(re)&&n.center.x*side>0)
  const covers=mesh.filter(n=>n.match(supports[key]?.[index])&&n.center.x*side>0)
  assert(group.length,key+' missing '+re+' '+side)
  const bounds=new Box3().setFromPoints(group.flatMap(n=>n.pts))
  for(const n of covers)assert(n.center.x>=bounds.min.x-.45&&n.center.x<=bounds.max.x+.45,
   key+' misplaced track housing '+n.id)
  const motion=hinge(group.filter(n=>n.size.x>1).flatMap(n=>n.pts))
  // The integrated fairings on the 777 project forward of the leading
  // edge. Fit between the two end ribs of the actual control surface.
  if(key==='b772'&&index===1){
   motion.p[1]+=.68;motion.p[2]+=1.29
   motion.a=[1,.105*side,.474*side]
  }
  add(group,motion)
  for(const n of covers){
   const {p,a}=motion
   const {x}=n.center
   const lead=p[2]+a[2]*(x-p[0])
   const y=p[1]+a[1]*(x-p[0])
   const front=n.center.z-.5*n.size.z
   const aft=n.center.z+.5*n.size.z
   // Keep the nose of a long fairing attached until its own joint.
   // Its tail follows the panel where their surfaces meet.
   const pivot=Math.min(lead,front+.18*n.size.z)
   const factor=Math.min(1,Math.max(.35,(aft-lead)/(aft-pivot)))
   const joint=n.size.x>1?motion:{t:'r',c:'flaps',p:vec(new Vector3(x,y,pivot)),a:[1,0,0],f:+(factor*motion.f).toFixed(3)}
   add([n],joint)
  }
 }
 console.log(key,count,'shafts',wings.length*2,'flap panels',Object.keys(data.parts).length,'parts')
 fittings[key]=data
}
await fs.writeFile('src/archive-fittings.json',JSON.stringify(fittings)+'\n')
