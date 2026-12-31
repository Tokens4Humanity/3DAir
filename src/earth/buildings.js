import {ShapeUtils,Vector2,Vector3} from 'three'
import {classifyRings,VectorTile} from '@mapbox/vector-tile'
import {PbfReader} from 'pbf'
import {PMTiles} from 'pmtiles'
import {ecef,unproject} from './geodesy.js'

const host='https://overturemaps-extras-us-west-2.s3.us-west-2.amazonaws.com'
const fallback='2026-12-16.0'

export function buildingSource(url,read=fetch,transfer=()=>{}){
 return {
  getKey:()=>url,
  async getBytes(offset,length,signal){
   if(length>12*1024*1024)throw Error('Building tile too large')
   const range='bytes='+offset+'-'+(offset+length-1)
   const timeout=AbortSignal.timeout(12000)
   const r=await read(url,{headers:{range},signal:signal?AbortSignal.any([signal,timeout]):timeout})
   if(r.status!==206){await r.body?.cancel();throw Error('Expected a building tile range')}
   const data=await r.arrayBuffer()
   if(data.byteLength!==length)throw Error('Incomplete building tile')
   transfer(length)
   return {data,etag:r.headers.get('etag')||undefined}
  }
 }
}

async function release(){
 const r=await fetch(host+'/?list-type=2&delimiter=%2F&prefix=tiles%2F&max-keys=40',{signal:AbortSignal.timeout(5000)})
 if(!r.ok)return fallback
 const versions=[...(await r.text()).matchAll(/<Prefix>tiles\/(\d{4}-\d\d-\d\d\.\d+)\/<\/Prefix>/g)]
 return versions.map(match=>match[1]).sort().at(-1)||fallback
}

// Use a single release per worker. Only the visible z14 tiles carry both
// the footprints and the full height and building-part attributes.
let archive
export async function footprints({x,y,z},signal,transfer){
 archive??=release().catch(()=>fallback).then(version=>new PMTiles(
  buildingSource(host+'/tiles/'+version+'/buildings.pmtiles',fetch,transfer)))
 const pm=await archive
 signal.throwIfAborted()
 const tile=await pm.getZxy(z,x,y,signal)
 if(!tile)return {}
 return new VectorTile(new PbfReader(new Uint8Array(tile.data))).layers
}

export function buildingShape(p){
 if(p.is_underground)return null
 const top=p.height??(p.num_floors?3.2*p.num_floors:6.4)
 const bottom=p.min_height??(p.min_floor?3.2*p.min_floor:0)
 if(!Number.isFinite(top)||!Number.isFinite(bottom)||top<=bottom||top<=0||top>1200)return null
 return {top,bottom,estimated:p.height==null}
}
function tint(text,fallback){
 if(!/^#[\da-f]{6}$/i.test(text))return fallback
 const rgb=parseInt(text.slice(1),16)
 return [rgb>>16,rgb>>8&255,rgb&255]
}

export function extrude(tile,layers,height){
 const {x,y,z}=tile
 const mid=unproject({x:x+.5,y:y+.5,z})
 const center=ecef(mid.lat,mid.lon)
 const positions=[],uv=[],wall=[],color=[],indices=[]
 const p=new Vector3()
 let count=0,estimated=0,style=0
 const emit=(point,alt,edge,rise,paint)=>{
  const {lat,lon}=unproject({x:x+point.x,y:y+point.y,z})
  ecef(lat,lon,alt,p).sub(center)
  positions.push(p.x,p.y,p.z)
  uv.push(point.x,point.y)
  wall.push(edge,rise)
  color.push(...paint,style)
 }
 const parts=new Set()
 for(const name of ['building_part','building']){
  const layer=layers[name]
  if(!layer)continue
  for(let i=0;i<layer.length;i++){
   const f=layer.feature(i),props=f.properties
   if(f.type!==3||parts.has(props.id))continue
   const shape=buildingShape(props)
   if(!shape)continue
   const roof=tint(props.roof_color,[165,163,157])
   const front=tint(props.facade_color,shape.top>40?[161,171,177]:[190,179,164])
   for(const rings of classifyRings(f.loadGeometry())){
    const [outer,...holes]=rings.map(r=>r.map(v=>new Vector2(v.x/f.extent,v.y/f.extent)))
    if(outer.length<4)continue
    const triangles=ShapeUtils.triangulateShape(outer,holes)
    if(!triangles.length)continue
    if(props.building_id)parts.add(props.building_id)
    const area=Math.abs(ShapeUtils.area(outer))*tile.width**2
    const tall=shape.top>38
    const warehouse=shape.top<22&&(area>1400||props.subtype==='industrial')
    const kind=warehouse?1:tall?3:shape.top>14?2:0
    // Keep window rhythm stable as a building crosses the tile edge.
    let seed=0
    for(const letter of String(props.id??i))seed=(seed*31+letter.charCodeAt(0))&63
    style=kind*64+seed
    count++
    if(shape.estimated)estimated++
    // A flat roof, with the base slightly buried to meet a sloped DEM.
    const centroid=outer.reduce((sum,v)=>sum.add(v),new Vector2()).multiplyScalar(1/outer.length)
    const ground=height(centroid.x,centroid.y)
    const top=ground+shape.top,bottom=ground+(shape.bottom>0?shape.bottom:-4)
    const start=positions.length/3,paths=[outer,...holes]
    for(const path of paths)for(const vertex of path)emit(vertex,top,0,-1,roof)
    // XYZ y increases south, so reverse the planar roof winding.
    for(const [a,b,c] of triangles)indices.push(start+a,start+c,start+b)
    for(const path of paths){
     for(let k=0;k<path.length;k++){
      const a=path[k],b=path[(k+1)%path.length]
      const first=positions.length/3
      emit(a,top,0,top-bottom,front)
      const distance=a.distanceTo(b)*tile.width
      emit(b,top,distance,top-bottom,front)
      emit(a,bottom,0,0,front)
      emit(b,bottom,distance,0,front)
      indices.push(first,first+1,first+2,first+2,first+1,first+3)
     }
    }
   }
  }
 }
 return {center,count,estimated,positions:new Float32Array(positions),uv:new Float32Array(uv),
  wall:new Float32Array(wall),color:new Uint8Array(color),indices:new Uint32Array(indices)}
}
