import assert from 'node:assert/strict'
import sharp from 'sharp'

// The 767-400ER source has a row of 46 open windows per side, with a
// five-metre solid section over the wing. Clip each extra opening out of
// the existing exterior and assign those exact triangles to the glass.
// This keeps the original curvature, paint UVs and shading on either side
// of the seam. No coplanar decals or interior geometry are involved.
export function extendGlazing(shell,glass){
 const vertex=(p,i)=>p.listSemantics().sort().map(k=>p.getAttribute(k).getElement(i,[]))
 const load=p=>{
  const count=p.getAttribute('POSITION').getCount()
  const data=Array.from({length:count},(_,i)=>vertex(p,i))
  return {data,indices:[...p.getIndices().getArray()]}
 }
 const body=load(shell),panes=load(glass)
 assert.deepEqual(shell.listSemantics().sort(),['NORMAL','POSITION','TEXCOORD_0'])
 assert.deepEqual(glass.listSemantics().sort(),['NORMAL','POSITION'])
 const xyz=i=>body.data[i][1]
 const area=(a,b,c)=>(b[2]-a[2])*(c[1]-a[1])-(c[2]-a[2])*(b[1]-a[1])
 const inserted=new Map()
 const add=i=>{
  if(!inserted.has(i))inserted.set(i,panes.data.push(body.data[i].slice(0,2))-1)
  return inserted.get(i)
 }
 const mix=(a,b,t)=>{
  const v=body.data[a].map((attr,j)=>attr.map((x,k)=>x+(body.data[b][j][k]-x)*t))
  const length=Math.hypot(...v[0])
  v[0]=v[0].map(x=>x/length)
  return body.data.push(v)-1
 }
 function split(poly,p,q){
  const inner=[],outer=[]
  let prev=poly.at(-1),d=area(p,q,xyz(prev))
  for(const i of poly){
   const f=area(p,q,xyz(i))
   if(d*f<0&&Math.abs(d)>1e-8&&Math.abs(f)>1e-8){
    const j=mix(prev,i,d/(d-f))
    inner.push(j);outer.push(j)
   }
   if(f>=-1e-8)inner.push(i)
   if(f<=1e-8)outer.push(i)
   prev=i;d=f
  }
  return [inner,outer]
 }
 function faces(poly,window){
  let size=0
  for(let i=2;i<poly.length;i++){
   const tri=[poly[0],poly[i-1],poly[i]]
   const a=Math.abs(area(...tri.map(xyz)))*.5
   if(a<1e-10)continue
   size+=a
   if(window)panes.indices.push(...tri.map(add))
   else body.indices.push(...tri)
  }
  return size
 }
 // Measured positions in model metres. The new panes have the same
 // octagonal profile and frame pitch as the adjacent source windows.
 const gap=(.67648+4.34893)/8
 const centers=[-11.997,...Array.from({length:7},(_,i)=>.67648-(i+1)*gap),5.702,7.645,18.945]
 for(const z of centers){
  const ring=[[-.0956,4.117],[.0956,4.117],[.1832,4.202],[.1832,4.557],[.0956,4.642],
   [-.0956,4.642],[-.1832,4.557],[-.1832,4.202]].map(([u,y])=>[0,y,z+u])
  const prior=body.indices,covered=[0,0]
  body.indices=[]
  for(let i=0;i<prior.length;i+=3){
   const tri=prior.slice(i,i+3),v=tri.map(xyz)
   if(v.every(a=>a[1]<4.117)||v.every(a=>a[1]>4.642)||v.every(a=>a[2]<z-.1832)||v.every(a=>a[2]>z+.1832)||
    !v.every(a=>Math.abs(a[0])>2.1)||Math.abs(area(...v))<1e-9){
    body.indices.push(...tri);continue
   }
   let clipped=tri
   const other=[]
   for(let j=0;j<ring.length&&clipped.length>=3;j++){
    const [inside,outside]=split(clipped,ring[j],ring[(j+1)%ring.length])
    if(outside.length>=3)other.push(outside)
    clipped=inside
   }
   if(clipped.length<3){body.indices.push(...tri);continue}
   for(const poly of other)faces(poly,false)
   covered[+(v[0][0]>0)]+=faces(clipped,true)
  }
  // Reject partial openings or accidental clipping of an overlapping part.
  const expected=.3664*.525-2*.0876*.085
  assert.ok(covered.every(a=>Math.abs(a-expected)<.00001),'Incomplete glazing at '+z+': '+covered)
 }
 function update(p,{data,indices}){
  const used=[...new Set(indices)]
  const index=new Map(used.map((old,j)=>[old,j]))
  assert.ok(used.length<65535)
  p.getIndices().setArray(new Uint16Array(indices.map(i=>index.get(i))))
  for(const [j,key] of p.listSemantics().sort().entries()){
   const attr=p.getAttribute(key)
   // The old cabin glass shares attributes with unrelated silver fittings.
   p.setAttribute(key,attr.clone().setArray(new Float32Array(used.flatMap(i=>data[i][j]))))
   if(attr.listParents().length===1)attr.dispose()
  }
 }
 update(shell,body);update(glass,panes)
}

// Restore the common barrel normals on the straight part of the fuselage.
// The source has individual normals for each facet next to the window cutouts.
export function cylinderNormals(p){
 const pos=p.getAttribute('POSITION'),normal=p.getAttribute('NORMAL')
 for(let i=0;i<pos.getCount();i++){
  const [x,y,z]=pos.getElement(i,[]),[nx,ny,nz]=normal.getElement(i,[])
  const u=x+.161,v=y-4.093,r=Math.hypot(u,v)
  if(Math.abs(nz)>.45||Math.abs(u)<1.86)continue
  const weight=Math.min(1,(20-Math.abs(z))*.55,(.17-Math.abs(r-2.50))*12)
  if(weight<=0)continue
  // The long starboard panel above the wing is wound inside out.
  // Preserve its sign so the double-sided shader flips it exactly once.
  const sign=nx*u<0?-1:1
  const n=[nx+(sign*u/r-nx)*weight,ny+(sign*v/r-ny)*weight,nz*(1-weight)]
  const length=Math.hypot(...n)
  normal.setElement(i,n.map(c=>c/length))
 }
}

// Each octagonal cutout includes the pale surround and rubber gasket. Use
// a separate emissive mask so the cabin glow never reaches the frames.
export async function windowFinish(doc,glass,stations){
 const pos=glass.getAttribute('POSITION'),mat=glass.getMaterial()
 const uv=new Float32Array(pos.getCount()*2)
 for(let i=0;i<pos.getCount();i++){
  const [x,y,z]=pos.getElement(i,[])
  const row=stations[+(x>0)]
  const j=row.findIndex(center=>Math.abs(center-z)<.19)
  assert.ok(j>=0,'Glazing vertex outside its fitted opening')
  const number=(13*j+7*+(x>0))%17
  const tile=number<8?0:number<13?1:number<16?2:3
  uv[2*i]=(tile+.5+(z-row[j])/.42)/4
  uv[2*i+1]=.5-(y-4.3795)/.60
 }
 glass.setAttribute('TEXCOORD_0',doc.createAccessor().setType('VEC2').setArray(uv).setBuffer(pos.getBuffer()))
 const texture=async (label,emission)=>{
  const tiles=['#233344','#313e50','#495565','#68717e'].map((shade,i)=>{
   const pane=emission?['#fff','#f0f0f0','#d3d3d3','#bbb'][i]:shade
   return `<g transform="translate(${i*210},0)">
    <rect width="210" height="300" fill="${emission?'black':'#d7dbe0'}"/>
    ${emission?'':`<rect x="34" y="46" width="142" height="208" rx="60" fill="url(#rim)" stroke="#878e97" stroke-width="2"/>`}
    <rect x="42" y="54" width="126" height="192" rx="53" fill="${pane}" stroke="${emission?'black':'#222c35'}" stroke-width="6"/>
    ${emission?'':'<rect x="45" y="57" width="120" height="186" rx="50" fill="url(#glass)"/>'}
   </g>`
  }).join('')
  const image=await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="840" height="300">
   <defs>
    <linearGradient id="glass" x2="0" y2="1"><stop stop-color="#020e23" stop-opacity=".52"/><stop offset="1" stop-color="#6387ab" stop-opacity=".08"/></linearGradient>
    <linearGradient id="rim" x2=".22" y2="1"><stop stop-color="#747e87"/><stop offset="1" stop-color="#f8fafc"/></linearGradient>
   </defs>${tiles}</svg>`)).removeAlpha().png().toBuffer()
  return doc.createTexture(label).setMimeType('image/png').setImage(image)
 }
 mat.setBaseColorFactor([1,1,1,1]).setMetallicFactor(.16).setRoughnessFactor(.21)
 mat.setBaseColorTexture(await texture('B764 window surrounds',false))
 mat.setEmissiveFactor([1,1,1]).setEmissiveTexture(await texture('B764 window lighting',true))
}
