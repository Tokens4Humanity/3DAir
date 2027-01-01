import {diff} from './motion.js'

// Observe only live tile instances. A negative stamp means the main
// camera already selected this tile. Eviction removes the stamp, so loading
// the same content again never counts as reuse. No content is retained.
export class TurnReuse{
 constructor(){this.reset()}
 reset(){
  this.first=new WeakMap()
  this.last=null
  this.stop()
 }
 stop(){this.angle=null;this.turn=null}
 frame(now,angle){
  this.now=now
  const delta=this.angle==null?0:Math.abs(diff(this.angle,angle))
  this.angle=angle
  if(this.turn&&now-this.turn.end>500)this.turn=null
  if(delta<.08)return
  const turn=this.turn??={start:now,end:now,travel:0,total:0,reused:0}
  turn.end=now
  turn.travel+=delta
  if(turn.travel>=8)this.last=turn
 }
 seen(tile,overhead){
  const stamp=this.first.get(tile)
  if(stamp===-1)return
  if(overhead){
   if(stamp==null)this.first.set(tile,this.now)
   return
  }
  this.first.set(tile,-1)
  if(!this.turn)return
  this.turn.total++
  if(stamp<this.turn.start)this.turn.reused++
 }
 evict(tile){this.first.delete(tile)}
}

// Intersect the actual camera frustum with the tangent plane at ground
// level. The map is north-up with 100 SVG units across. This also handles
// a view straight down, a camera offset behind the plane and a narrow lens.
// Real ridges and buildings may intersect the view above this plane.
export function viewFootprint(camera,frame,agl,width){
 if(camera.frustum){
  const {frustum,positionWC:eye,directionWC:direction,rightWC:right,upWC:up}=camera
  camera={fovy:frustum.fovy,aspect:frustum.aspectRatio,eye,direction,right,up}
 }
 const {fovy,aspect,eye,direction:d,right,up}=camera
 const scale=width/100,dy=Math.tan(fovy*.5),dx=dy*aspect
 const axis=i=>({x:frame[i],y:frame[i+1],z:frame[i+2]})
 const eastAxis=frame.east??axis(0),northAxis=frame.north??axis(4)
 const center=frame.center??axis(12),vertical=frame.up??axis(8)
 const x=center.x-eye.x-vertical.x*agl,y=center.y-eye.y-vertical.y*agl,z=center.z-eye.z-vertical.z*agl
 let poly=[[-55,-55],[55,-55],[55,55],[-55,55]]
 for(let i=0;i<4;i++){
  const n=i<2?right:up,k=i<2?dx:dy,v=i%2===0?1:-1
  const a=d.x*k+n.x*v,b=d.y*k+n.y*v,c=d.z*k+n.z*v
  const east=(a*eastAxis.x+b*eastAxis.y+c*eastAxis.z)*scale
  const south=-(a*northAxis.x+b*northAxis.y+c*northAxis.z)*scale
  const offset=a*x+b*y+c*z
  const distance=p=>p[0]*east+p[1]*south+offset
  const out=[]
  let prev=poly.at(-1),start=distance(prev)
  for(const p of poly){
   const end=distance(p)
   if((start>=0)!==(end>=0)){
    const factor=start/(start-end)
    out.push([prev[0]+factor*(p[0]-prev[0]),prev[1]+factor*(p[1]-prev[1])])
   }
   if(end>=0)out.push(p)
   prev=p;start=end
  }
  if(out.length<3)return ''
  poly=out
 }
 return 'M'+poly.map(p=>p.map(x=>x.toFixed(2)).join(' ')).join('L')+'Z'
}
