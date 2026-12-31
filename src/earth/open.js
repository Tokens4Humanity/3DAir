import {Scene,Vector3} from 'three'
import {project} from './geodesy.js'
import {renderedHeight} from './topography.js'
import {Coverage,resolveCoverage} from './coverage.js'
import {imageryZoom} from './raster.js'
import {TileStore} from './tile-store.js'
import {CityShadows} from './city-shadows.js'
import {Bridges} from './bridges.js'
import {makeTile} from './material.js'
import {RoofAtlas,prepareRoofs} from './roof.js'

// Load one continuous layer before the final detail. Never request every
// intermediate level or neighbours outside the camera's selection.
function prioritize(plan,store,coverage=.48){
 const first=[],detail=[]
 function walk(node,covered=false){
  const {tile,children,pixels}=node
  if(!children){detail.push(node);return}
  if(!covered&&tile.z>=6&&(pixels<=plan.threshold*2/coverage||tile.z>=12)){
   if(!store.get(tile))first.push(node)
   covered=true
  }
  for(const child of children)walk(child,covered)
 }
 for(const root of plan.roots)walk(root)
 const order=nodes=>nodes.sort((a,b)=>a.range-b.range).map(n=>n.tile)
 return {first:order(first),detail:order(detail)}
}

const empty={roots:[],leaves:[]}
const vector=new Vector3()
function nearby(plan,view){
 if(!view)return []
 return plan.leaves.sort((a,b)=>a.center.distanceToSquared(view.eye)-b.center.distanceToSquared(view.eye))
  .slice(0,32).map(tile=>tile.structure??={base:tile,boundingSphere:tile.boundingSphere})
}
function roofSource(tile){
 let source=tile
 while(source.z>imageryZoom(tile))source=source.parent
 return source
}

export class OpenSurface{
 constructor(service,{loaded,unloaded,limit=12}={}){
  this.roofs=new RoofAtlas()
  this.bridges=new Bridges()
  this.shadows=new CityShadows()
  this.scene=new Scene()
  this.scene.matrixAutoUpdate=false
  this.service=service
  this.coverage=new Coverage()
  this.selection=[]
  this.globe=[]
  this.sources=new Set()
  this.version=0
  this.kind='terrain'
  const makeStore=(structures,limit)=>new TileStore({
   limit,
   load:async (record,signal)=>{
    const {x,y,z,lat,lon,width}=record.base??record
    const data=await service.request(structures?'buildings':'ground',{x,y,z,lat,lon,width},signal)
    return makeTile(data,structures)
   },
   onLoad:(tile,item)=>{
    if(!structures){
     tile.low=item.low;tile.high=item.high
     tile.resident=true
    }
    this.version++
    if(item.mesh)loaded?.(tile)
   },
   onUnload:tile=>{
    tile.resident=false
    this.version++
    unloaded?.(tile)
   }
  })
  this.land=makeStore(false,limit)
  this.city=makeStore(true,3)
 }
 sample({lat,lon}){
  for(const layer of [this.selection,this.globe])for(const tile of layer){
   if(tile.base)continue
   const {x,y}=project(lat,lon,tile.z)
   const u=x-tile.x,v=y-tile.y
   if(u>=0&&u<=1&&v>=0&&v<=1)return renderedHeight(this.land.get(tile),u,v)
  }
 }
 get processing(){return Number(!!this.roofs.pending)+Number(!!this.shadows.pending)}
 get queued(){return this.land.queue.length+this.city.queue.length}
 get pending(){return this.land.pending+this.city.pending+this.processing}
 get failed(){return this.land.failed.size+this.city.failed.size}
 get memoryBytes(){return Math.round(this.land.bytes+this.city.bytes+this.roofs.bytes+this.bridges.bytes+this.shadows.bytes)}
 get received(){return this.service.received}
 get settled(){return !this.pending&&(this.covered||this.held)}
 plan(view,height,ground,agl,disk,threshold){
  if(!view)return {terrain:empty,buildings:[],first:[],detail:[]}
  const options={view,height,ground,disk}
  const terrain=this.coverage.select({...options,threshold,maxZoom:imageryZoom})
  const city=agl<5200&&height>0?this.coverage.select({...options,
   minZoom:14,maxZoom:()=>14,rangeLimit:Math.max(4200,Math.min(8000,agl*3+3600)),buildings:true}):empty
  return {terrain,buildings:nearby(city,view),...prioritize(terrain,this.land,this.quality?.coverage)}
 }
 update({frame,view,inset,height,ground,agl,radius,budget,progress,now,hold=false,scale=1,quality,detail}){
  this.height=height
  this.frame=frame
  this.held=hold
  this.budget=budget
  this.quality=quality
  const arrival=progress<.65
  const main=this.plan(view,height,ground,agl,0,arrival?940:460)
  const overhead=this.plan(inset,detail??896*scale,ground,agl,radius,320)
  const buildings=arrival?[]:[...new Set([...main.buildings,...overhead.buildings])]
  const roofs=buildings.map(t=>roofSource(t.base))
  const tiles=[...main.first,...main.detail,...overhead.first,...overhead.detail,...roofs]
  this.land.request(tiles,hold,now)
  this.city.request(buildings,hold,now)
  const sources=this.sources
  sources.clear()
  this.buildings=0;this.estimated=0
  this.qualityStats={roofs:0,inferredRoofs:0}
  const selected=new Set()
  const collect=plan=>{
   const result=resolveCoverage(plan.terrain,tile=>!!this.land.get(tile))
   for(const tile of result.selection){
    tile.firstVisible??=now
    sources.add(this.land.get(tile).source)
    selected.add(tile)
   }
   for(const tile of plan.buildings){
    const item=this.city.get(tile)
    if(!item?.mesh)continue
    let t=roofSource(tile.base)
    while(t&&!this.land.get(t))t=t.parent
    if(!t)continue
    const {map,crop,source}=this.land.get(t)
    const n=2**(tile.base.z-t.z)
    item.uniforms.ortho.value=map
    item.crop.set(crop.x+(tile.base.x%n)*crop.z/n,crop.y+(tile.base.y%n)*crop.z/n,crop.z/n)
    if(!selected.has(tile)){
     this.buildings+=item.count;this.estimated+=item.estimated
     this.qualityStats.roofs+=item.roofs
     this.qualityStats.inferredRoofs+=item.inferredRoofs
    }
    sources.add(source)
    selected.add(t);selected.add(tile)
    tile.firstVisible??=now
    result.selection.push(tile)
   }
   return result
  }
  const primary=collect(main),secondary=collect(overhead)
  this.lightPlan={frame,agl,height,now,casters:[...selected].filter(t=>t.base)}
  this.planRoofs=prepareRoofs(selected,t=>this.land.get(t))
  this.selection=primary.selection
  this.globe=secondary.selection
  this.covered=primary.covered&&secondary.covered
  this.scene.matrix.copy(frame.toLocal)
  this.scene.matrixWorldNeedsUpdate=true
  // Prefer dropping distant buildings to leaving a hole in either camera.
  for(const tile of [...main.detail,...overhead.detail,...buildings,...roofs])selected.add(tile)
  this.city.trim(Math.max(budget*.27,budget-this.land.bytes),selected)
  this.land.trim(budget-this.city.bytes,selected)
 }
 render(renderer,view,overhead,sun){
  if(this.planRoofs){
   this.roofs.update(renderer,this.planRoofs,this.city)
   this.planRoofs=null
  }
  const scene=this.scene
  scene.clear()
  const logFar=Math.log2(1+view.camera.far)
  const sunEye=vector.set(sun.x,sun.z,-sun.y).transformDirection(view.camera.matrixWorldInverse)
  const shadows=this.shadows
  if(this.lightPlan){
   const plan=this.lightPlan
   for(const tile of plan.casters){
    if(tile.base.center.distanceTo(plan.frame.center)>Math.min(10500,plan.agl*5+4000))continue
    scene.add(this.city.get(tile).mesh)
   }
   this.bridges.add(scene,view,overhead?896:this.height,sunEye)
   shadows.update(renderer,scene,{...plan,sun})
   this.lightPlan=null
   this.qualityStats.shadowPasses=shadows.captures
   scene.clear()
  }
  const matrix=shadows.forEye(this.frame,view.camera)
  for(const tile of overhead?this.globe:this.selection){
   const item=tile.base?this.city.get(tile):this.land.get(tile)
   if(!item?.mesh)continue
   item.uniforms.cityMatrix.value=matrix
   item.uniforms.cityDepth.value=shadows.target?.depthTexture??null
   item.uniforms.citySettings.value=shadows.settings
   item.uniforms.logFar.value=logFar
   item.uniforms.sunEye.value.copy(sunEye)
   scene.add(item.mesh)
  }
  const bridges=this.bridges.add(scene,view,overhead?896:this.height,sunEye)
  this.qualityStats[overhead?'globeBridges':'bridges']=bridges
  renderer.render(scene,view.camera)
 }
 releaseGraphics(){
  for(const store of [this.land,this.city]){
   for(const item of store.resident.values()){
    item.map?.dispose()
    item.mesh?.material.dispose()
    item.mesh?.geometry.dispose()
   }
  }
  this.shadows.dispose()
  this.bridges.dispose()
  this.roofs.dispose()
  this.roofs=new RoofAtlas()
  this.version++
 }
 suspend(){
  this.land.request([],true)
  this.city.request([],true)
 }
 dispose(){
  this.shadows.dispose()
  this.bridges.dispose()
  this.roofs.dispose()
  this.land.clear()
  this.city.clear()
  this.scene.clear()
  this.selection=[];this.globe=[]
 }
}
