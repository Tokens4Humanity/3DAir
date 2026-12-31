import {meanSeaLevel} from 'egm96-universal'
import {project,unproject} from './geodesy.js'
import {HeightPool,readImage} from './raster.js'
import {meshGrid,sampleTile,elevation} from './topography.js'
import {footprints,extrude} from './buildings.js'

const pool=new HeightPool()
const jobs=new Map()
async function sample({lat,lon},signal){
 if(Math.abs(lat)>85.051129)return
 const t=project(lat,lon,12)
 const raster=await pool.get(t,signal)
 return elevation(raster,t.x-raster.x,t.y-raster.y)+meanSeaLevel(lat,lon)
}
async function build(kind,tile,signal){
 if(kind==='sample')return Promise.all(tile.map(p=>sample(p,signal).catch(()=>undefined)))
 if(kind==='buildings'){
  const layers=await footprints(tile,signal,bytes=>self.postMessage({bytes}))
  if(!layers.building&&!layers.building_part)return {count:0}
  const height=sampleTile(await pool.get(tile,signal),tile)
  const {x,y,z}=tile
  return extrude(tile,layers,(u,v)=>{
   const {lat,lon}=unproject({x:x+u,y:y+v,z})
   return height(u,v)+meanSeaLevel(lat,lon)
  })
 }
 // Start both reads together. Even when a DEM is missing, close an
 // already decoded bitmap before falling back to the coarser parent.
 const terrain=pool.get(tile,signal).catch(()=>null)
 const image=await readImage(tile,signal)
 try{
  const raster=await terrain
  signal.throwIfAborted()
  if(!raster)throw Error('Height unavailable')
  const segments=tile.z<12?64:tile.z<14?96:tile.z<16?48:20
  return {...image,...meshGrid(tile,segments,sampleTile(raster,tile),meanSeaLevel)}
 }catch(error){image.image.close();throw error}
}

self.onmessage=async ({data:{id,kind,tile,cancel}})=>{
 if(cancel){jobs.get(cancel)?.abort();return}
 const controller=new AbortController()
 jobs.set(id,controller)
 try{
  const result=await build(kind,tile,controller.signal)
  const buffers=Object.values(result).filter(ArrayBuffer.isView).map(a=>a.buffer)
  if(result.image)buffers.push(result.image)
  self.postMessage({id,result},buffers)
 }catch{self.postMessage({id,error:true})}
 finally{jobs.delete(id)}
}
