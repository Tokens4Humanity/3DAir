import {Vector3} from 'three'
import {ecef,localFrame,unproject} from './geodesy.js'

// Fit a box only to a distinct roof in a row of similarly oriented
// rectangles. These are illustrations of freight, never live vehicles.
// The sole input is the visible NJOGIS 2020 ortho at native resolution.
export async function loadCargo(tile,{source,crop,image},ground){
 if(source!=='nj'||tile.z!==18||crop?.[2]!==1||typeof VideoFrame==='undefined')return null
 const n=image.width
 if(n!==256||image.height!==n)return null
 const frame=new VideoFrame(image,{timestamp:0})
 try{
  const data=new Uint8Array(n*n*4)
  await frame.copyTo(data,{format:'RGBA'})
  return fitCargo(tile,data,n,ground)
 }finally{frame.close()}
}

function roofColors(data,n){
 const mask=new Uint8Array(n*n)
 for(let i=0;i<mask.length;i++){
  const r=data[i*4],g=data[i*4+1],b=data[i*4+2]
  if(r-b>23&&r-g>14)mask[i]=1
  else if(b-r>22&&b-g>4)mask[i]=2
  else if(g-r>10&&b-r>7&&g-b>2)mask[i]=3
  else if(Math.min(r,g,b)>183)mask[i]=4
 }
 return mask
}

// Connected components yield a centroid and a major axis from the
// second moments. Measure length and width in that rotated frame.
function roofs(data,n,scale){
 const mask=roofColors(data,n),queue=new Uint32Array(n*n)
 const boxes=[]
 for(let i=0;i<mask.length;i++){
  if(!mask[i])continue
  const type=mask[i]
  let count=1,x=0,y=0,xx=0,yy=0,xy=0
  mask[i]=0;queue[0]=i
  const visit=k=>{
   if(mask[k]===type){mask[k]=0;queue[count++]=k}
  }
  for(let j=0;j<count;j++){
   const k=queue[j],a=k%n,b=Math.floor(k/n)
   x+=a;y+=b;xx+=a*a;yy+=b*b;xy+=a*b
   if(a)visit(k-1)
   if(a+1<n)visit(k+1)
   visit(k-n);visit(k+n)
  }
  const area=count*scale**2
  if(area<10||area>54)continue
  x/=count;y/=count
  const angle=Math.atan2(2*(xy/count-x*y),xx/count-x*x-yy/count+y*y)*.5
  const c=Math.cos(angle),s=Math.sin(angle)
  let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity
  let r=0,g=0,b=0
  for(let j=0;j<count;j++){
   const k=queue[j],dx=k%n-x,dy=Math.floor(k/n)-y
   const u=dx*c+dy*s,v=dy*c-dx*s
   left=Math.min(left,u);right=Math.max(right,u)
   top=Math.min(top,v);bottom=Math.max(bottom,v)
   r+=data[k*4];g+=data[k*4+1];b+=data[k*4+2]
  }
  const width=(bottom-top+1)*scale,length=(right-left+1)*scale
  if(width<1.7||width>4.2||length<9||length>17.5||area<.56*length*width)continue
  boxes.push({x:x+.5,y:y+.5,c,s,length,rgb:[r/count,g/count,b/count]})
 }
 return boxes
}
function sameRow(a,b,scale){
 if(a===b||Math.abs(a.c*b.s-a.s*b.c)>.105)return false
 const dx=(b.x-a.x)*scale,dy=(b.y-a.y)*scale
 const side=Math.abs(dy*a.c-dx*a.s)
 return side>=2.12&&side<19&&Math.abs(dx*a.c+dy*a.s)<1.9
}
export function fitCargo({x,y,z,width},data,n,ground){
 const scale=width/n,boxes=roofs(data,n,scale)
 const frame=localFrame(unproject({x:x+.5,y:y+.5,z}),0)
 const matrices=[],colors=[],p=new Vector3()
 for(const box of boxes){
  const matches=boxes.filter(other=>sameRow(box,other,scale))
  if(matches.length<2)continue
  const u=box.x/n,v=box.y/n
  const {lat,lon}=unproject({x:x+u,y:y+v,z})
  const length=Math.min(16.2,Math.max(10.2,box.length-.35))
  const height=2.6
  ecef(lat,lon,ground(u,v)+height*.5,p).applyMatrix4(frame.toLocal)
  const {c,s}=box
  matrices.push(c*length,0,s*length,0,0,height,0,0,-s*2.38,0,c*2.38,0,p.x,p.y,p.z,1)
  colors.push(...box.rgb)
 }
 return {count:matrices.length/16,transform:frame.toEarth.toArray(),
  matrices:new Float32Array(matrices),colors:new Uint8Array(colors)}
}
