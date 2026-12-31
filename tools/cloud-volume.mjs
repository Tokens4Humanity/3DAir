// Deterministic tileable value + cellular noise volume, packed into an RGB
// atlas for WebGL2. One wrapped pixel around every slice permits bilinear
// filtering right through each seam. All channels encode data, not imagery.
import sharp from 'sharp'
import fs from 'node:fs/promises'
const size=96,columns=12,rows=size/columns,pitch=size+2,width=columns*pitch,height=rows*pitch
let state=139528
function rand(){state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296}
const mix=(x,y,k)=>x+(y-x)*k,fade=t=>t*t*(3-2*t)
const field=new Float32Array(size**3*3)
for(const cells of [3,6,12,24,48]){
 const data=Float32Array.from({length:cells**3*4},rand)
 const get=(x,y,z)=>(((z+cells)%cells*cells+(y+cells)%cells)*cells+(x+cells)%cells)*4
 const a=[0,.47,.267,.148,.078,.037][Math.log2(cells/3)+1]
 const b=cells===6?.63:cells===12?.26:cells===24?.11:0
 const c=cells===12?.57:cells===24?.3:cells===48?.13:0
 let idx=0
 for(let k=0;k<size;k++)for(let j=0;j<size;j++)for(let i=0;i<size;i++){
  const x=i*cells/size,y=j*cells/size,z=k*cells/size,p=Math.floor(x),q=Math.floor(y),r=Math.floor(z)
  const u=fade(x-p),v=fade(y-q),w=fade(z-r)
  const lo=mix(mix(data[get(p,q,r)],data[get(p+1,q,r)],u),mix(data[get(p,q+1,r)],data[get(p+1,q+1,r)],u),v)
  const hi=mix(mix(data[get(p,q,r+1)],data[get(p+1,q,r+1)],u),mix(data[get(p,q+1,r+1)],data[get(p+1,q+1,r+1)],u),v)
  field[idx++]+=a*mix(lo,hi,w)
  let d=2
  if(b||c)for(let l=r-1;l<=r+1;l++)for(let m=q-1;m<=q+1;m++)for(let n=p-1;n<=p+1;n++){
   const k=get(n,m,l)
   const dx=n+data[k+1]-x,dy=m+data[k+2]-y,dz=l+data[k+3]-z
   d=Math.min(dx*dx+dy*dy+dz*dz,d)
  }
  const value=1-Math.min(1,Math.sqrt(d)*.94)
  field[idx++]+=b*value
  field[idx++]+=c*value
 }
}
const data=new Uint8Array(width*height*3)
for(let z=0;z<size;z++)for(let j=-1;j<=size;j++)for(let i=-1;i<=size;i++){
 const h=3*(((Math.floor(z/columns)*pitch+j+1)*width)+(z%columns*pitch+i+1))
 const q=3*((z*size+((j+size)%size))*size+(i+size)%size)
 for(let channel=0;channel<3;channel++)data[h+channel]=Math.round(255*field[q+channel])
}
await fs.mkdir('public/sky',{recursive:true})
const result=await sharp(data,{raw:{width,height,channels:3}}).png({compressionLevel:9}).toFile('public/sky/volume.png')
console.log(result.width,result.height,result.size)
