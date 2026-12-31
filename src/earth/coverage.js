import {Frustum,Sphere,Vector3} from 'three'
import {ecef,rad,radius,tileId,unproject} from './geodesy.js'

function describe(x,y,z,parent){
 const {lat,lon}=unproject({x:x+.5,y:y+.5,z})
 const width=2*Math.PI*radius*Math.cos(lat*rad)*2**-z
 const normal=new Vector3(Math.cos(lat*rad)*Math.cos(lon*rad),Math.cos(lat*rad)*Math.sin(lon*rad),Math.sin(lat*rad))
 const east=new Vector3(-Math.sin(lon*rad),Math.cos(lon*rad),0)
 const north=new Vector3().crossVectors(normal,east)
 const center=ecef(lat,lon)
 const tile={x,y,z,width,lat,lon,parent,normal,east,north,center}
 tile.id=tileId(tile)
 tile.geometricError=width/256
 tile.boundingSphere=new Sphere(center,.78*width)
 return tile
}

// Keep selection and residency separate. Each camera walks its own set of
// visible children. Both resolve to the same tile identities.
export class Coverage{
 constructor(){
  this.tiles=new Map()
  this.frame=0
 }
 select({view,height,ground,minZoom=6,maxZoom=()=>16,threshold=460,disk=0,rangeLimit=Infinity,buildings=false}){
  const leaves=[],branches=[]
  const frustum=new Frustum().setFromProjectionMatrix(view.clip)
  const resolution=height/(2*Math.tan(view.fovy*.5))
  const delta=new Vector3(),box=new Sphere()
  const stamp=++this.frame
  const visit=(x,y,z,parent)=>{
   const id=z+'/'+x+'/'+y
   let tile=this.tiles.get(id)
   if(!tile)this.tiles.set(id,tile=describe(x,y,z,parent))
   tile.used=stamp
   const {center,width,normal,east,north}=tile
   // As the surface arrives tighten the vertical bounds. Before that
   // leave room for ridges above or below the ground under the aircraft.
   const low=tile.low??Math.max(-500,ground-width*.4-200)
   const high=(tile.high??Math.min(8900,ground+width*.4+260))+(buildings?550:0)
   const mid=(low+high)/2
   box.center.copy(center).addScaledVector(normal,mid)
   box.radius=Math.hypot(width*(z<6?1.1:.75),(high-low)*.5)+width*width/(4*radius)
   if(z>=4&&!frustum.intersectsSphere(box))return
   delta.subVectors(view.eye,center)
   const altitude=delta.dot(normal)
   // A sphere alone admits the far corners of a wide, downward
   // frustum. Test the actual footprint on each tangent axis too.
   const half=width*(.505+2*2**-z)
   const vertical=(high-low)/2+width*width/(4*radius)
   const horizontal=Math.hypot(Math.max(0,Math.abs(delta.dot(east))-half),
    Math.max(0,Math.abs(delta.dot(north))-half))
   if(z>=5){
    if(horizontal>rangeLimit||disk&&horizontal>disk*1.01)return
    for(const plane of frustum.planes){
     const n=plane.normal
     const extent=half*(Math.abs(n.dot(east))+Math.abs(n.dot(north)))+vertical*Math.abs(n.dot(normal))
     if(plane.distanceToPoint(box.center)<-extent)return
    }
   }
   const range=Math.hypot(horizontal,altitude-(tile.high==null?ground:mid))
   const pixels=resolution*width/Math.max(60,range)
   const node={tile,range,pixels}
   if(z<minZoom||pixels>threshold&&z<maxZoom(tile)){
    const children=[]
    for(let i=0;i<4;i++){
     const child=visit(2*x+i%2,2*y+(i>>1),z+1,tile)
     if(child)children.push(child)
    }
    if(!children.length)return
    node.children=children
    if(z>=6)branches.push(node)
   }else leaves.push(tile)
   return node
  }
  const root=visit(0,0,0,null)
  const roots=root?[root]:[]
  // Drop unused spatial metadata as the aircraft moves. The owner keeps
  // resident identities alive long enough to measure actual reuse.
  if(stamp%90===0)for(const [id,t] of this.tiles){
   if(stamp-t.used>180&&!t.resident)this.tiles.delete(id)
  }
  return {roots,leaves,branches,threshold}
 }
}

// A partial set of children can leave holes or fight its parent in depth.
// Swap the whole visible group, keeping the parent until coverage is complete.
export function resolveCoverage(plan,loaded){
 const selection=[]
 const resolve=node=>{
  const begin=selection.length
  if(node.children){
   let complete=true
   for(const child of node.children)if(!resolve(child))complete=false
   if(complete)return true
  }
  if(!loaded(node.tile))return false
  selection.length=begin
  selection.push(node.tile)
  return true
 }
 let covered=true
 for(const root of plan.roots)if(!resolve(root))covered=false
 return {selection,covered}
}
