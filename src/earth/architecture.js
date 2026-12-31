// One recipe per footprint, shared across views and tile boundaries.
// Source heights are relative to the local terrain, never to the ellipsoid.
export function buildingShape(p){
 if(p.is_underground)return null
 const top=p.height??(p.num_floors?3.2*p.num_floors:6.4)
 const bottom=p.min_height??(p.min_floor?3.2*p.min_floor:0)
 if(!Number.isFinite(top)||!Number.isFinite(bottom)||top<=bottom||top<=0||top>1200)return null
 return {top,bottom,estimated:p.height==null}
}

// Inferred finishes. The index travels with a five-bit seed in paint.a.
const finishes={
 house:[0xc2b3a0,0xb09e8e,0xd2c7b8,0xb3bab5,0x927668],
 industrial:[0xaaa8a0,0xbcbbb6,0xa3a19b,0xb1b6b9,0xbdafa0],
 apartment:[0xccbeaf,0xbba58e,0xd2c3ab,0x9e8a7b,0xb3aaa2],
 tower:[0xb1b5b5,0xc0b9ac,0x999e9f,0x858b90,0xb6aa98],
 brick:[0x925843,0xa56551,0x744633,0x915a47,0xa98569],
 glass:[0x647580,0x899da6,0x64787a,0x708089,0x5d6e77],
 stone:[0xc1b5a1,0xc7c1ba,0xbcb5a5,0xb6b3ac,0xbab5af],
 metal:[0x9e9fa2,0x899194,0x949da2,0xb2b4b5,0xbbbbb8]
}
const indices=Object.keys(finishes)
function tint(text,fallback){
 const rgb=/^#[\da-f]{6}$/i.test(text)?parseInt(text.slice(1),16):fallback
 return [rgb>>16,rgb>>8&255,rgb&255]
}
function finishOf(p,top,area,seed){
 if(p.facade_material==='brick'||p.facade_material==='glass')return p.facade_material
 if(['warehouse','industrial','hangar'].includes(p.class)||top<22&&(area>1400||p.subtype==='industrial'))return 'industrial'
 if(p.facade_material==='metal')return 'metal'
 if(p.facade_material==='stone'||p.facade_material==='concrete')return 'stone'
 if(top>38)return seed%5===1?'glass':'tower'
 if(top>14)return seed%3===0?'brick':'apartment'
 return seed%5===0?'brick':'house'
}
export function facade(p,area,shape=buildingShape(p),id=p.id){
 let seed=0
 for(const letter of String(id))seed=(Math.imul(seed,31)+letter.charCodeAt(0))>>>0
 const {top,bottom}=shape
 const finish=finishOf(p,top,area,seed)
 const colors=finishes[finish]
 const rise=top-bottom
 const levels=p.num_floors-(p.min_floor||0)
 const floor=levels>0&&rise/levels>=2&&rise/levels<=7?rise/levels:
  rise/Math.max(1,Math.round(rise/(finish==='industrial'?6.5:3.2)))
 return {finish,style:indices.indexOf(finish)*32+(seed&31),floor,
  color:tint(p.facade_color,colors[seed%colors.length]),roof:tint(p.roof_color,0xaaa69d)}
}

// OSM defines the bearing from high to low on a single slope. Other
// sources can encode a ridge direction, so require a known convention.
// Tile y increases south. Snap the two ends for quantized vector edges.
function singleSlope(p,outline,width,rise){
 if(p['@geometry_source']!=='OpenStreetMap'||!Number.isFinite(p.roof_direction))return
 const angle=p.roof_direction*Math.PI/180
 const east=Math.sin(angle),south=-Math.cos(angle)
 const run=outline.map(v=>v.x*east+v.y*south)
 const start=Math.min(...run),span=Math.max(...run)-start
 if(span*width<1)return
 const heights=run.map(t=>{
  const u=(t-start)/span
  return u<.025?rise:u>.975?0:rise*(1-u)
 })
 const across=outline.map(v=>(v.y*east-v.x*south)*width),min=Math.min(...across)
 return {rise,heights,edge:across.map(x=>x-min),glass:p.roof_material==='glass'}
}

function pyramid(outline,rise){
 let sign
 for(let i=0;i<outline.length;i++){
  const a=outline[i],b=outline[(i+1)%outline.length],c=outline[(i+2)%outline.length]
  const turn=Math.sign((b.x-a.x)*(c.y-b.y)-(b.y-a.y)*(c.x-b.x))
  if(turn&&sign&&turn!==sign)return
  if(turn)sign=turn
 }
 if(!sign)return
 const apex=outline[0].clone().set(0,0)
 for(const p of outline)apex.add(p)
 return {rise,apex:apex.multiplyScalar(1/outline.length)}
}

// Fit ridges only where the measured plan supports a single roof. A
// courtyard, concave plan or malformed height keeps its original outline.
export function fitRoof(p,shape,outline,width,area){
 let type=p.roof_shape
 if(outline.length<=64&&Number.isFinite(p.roof_height)&&p.roof_height>=.3&&p.roof_height<shape.top-shape.bottom){
  if(type==='skillion')return singleSlope(p,outline,width,p.roof_height)
  if(type==='pyramidal')return pyramid(outline,p.roof_height)
 }
 if(outline.length!==4)return
 if(type==null&&area>=36&&area<=260&&shape.top<=11&&shape.bottom===0&&
  (['detached','house','semidetached_house'].includes(p.class)||!p.class&&!p.building_id&&shape.top<=9)){
  type='gabled'
 }
 if(!['gabled','hipped','pyramidal'].includes(type))return
 let [a,b,c,d]=outline
 const first=a.distanceTo(b)*width,second=b.distanceTo(c)*width
 if(Math.min(first,second)<3||Math.abs(first*second-area)>area*.09)return
 // Reject skewed quads and trapezoids that leave the ridge outside the eaves.
 if(Math.abs(a.x+c.x-b.x-d.x)*width>1||Math.abs(a.y+c.y-b.y-d.y)*width>1)return
 if((first<second)!==(p.roof_orientation==='across'))[a,b,c,d]=[b,c,d,a]
 const span=b.distanceTo(c)*width
 const rise=p.roof_height??Math.min(span*.22,(shape.top-shape.bottom)*.33)
 if(!Number.isFinite(rise)||rise<.3||rise>=shape.top-shape.bottom)return
 const left=a.clone().lerp(d,.5),right=b.clone().lerp(c,.5)
 const offset=type==='gabled'?0:type==='pyramidal'?.5:Math.min(.5,.5*span/(width*left.distanceTo(right)))
 const start=left.clone().lerp(right,offset),end=right.lerp(left,offset)
 return {outline:[a,b,c,d],start,end,rise,gable:offset===0,peak:offset===.5,
  inferred:p.roof_shape==null||p.roof_height==null}
}
