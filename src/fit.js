import {Vector3} from 'three'

// Cache the actual posed geometry in units of aircraft size. Flight models have
// very different span-to-length ratios and off-centre tails. An axis-aligned
// box wastes much of the screen and often includes the entire landing stroke.
export function silhouette(air){
 const pts=[],p=new Vector3()
 air.pivot.traverseVisible(n=>{
  if(!n.isMesh||n.material.userData.decal)return
  const attr=n.geometry.attributes.position
  const stride=Math.max(1,Math.floor(attr.count/4800))
  for(let i=0;i<attr.count;i+=stride){
   p.fromBufferAttribute(attr,i).applyMatrix4(n.matrixWorld).divideScalar(air.span)
   pts.push(p.x,p.y,p.z)
  }
 })
 return new Float32Array(pts)
}
export function cameraFit(pts,a,e,d,aspect,availableW,availableH){
 const sa=Math.sin(a),ca=Math.cos(a),se=Math.sin(e),ce=Math.cos(e)
 let left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity
 for(let i=0;i<pts.length;i+=3){
  const x=pts[i],y=pts[i+1],z=pts[i+2]
  const horizontal=x*sa-z*ca,inv=1/(d-horizontal*ce-y*se)
  const u=(-x*ca-z*sa)*inv,v=(y*ce-horizontal*se)*inv
  if(u<left)left=u
  if(u>right)right=u
  if(v<bottom)bottom=v
  if(v>top)top=v
 }
 // Leave some space for the projected shadow and room to orbit narrow craft.
 const half=Math.max(.157,(top-bottom)/(2*availableH),(right-left)/(2*availableW*aspect))
 return {half,x:(right+left)/(4*half*aspect),y:-(top+bottom)/(4*half)}
}
