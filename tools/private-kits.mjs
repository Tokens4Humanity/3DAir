import sharp from 'sharp'
import fs from 'node:fs/promises'
// The supplied PA-23 trainer scheme carries six roundels. Interpolate the
// existing shaded paint across their exact UV islands for a civilian finish.
const src='.local/fgaddon/Piper-PA-23/Models/texture.png'
const {data,info:{width,height}}=await sharp(src).removeAlpha().raw().toBuffer({resolveWithObject:true})
if(width!==2048||height!==2048)throw Error('PA-23 source dimensions changed')
for(const [x,y,r]of [[1395,411,35],[673,734,35],[158,966,58],[1423,964,58],[158,1269,58],[1423,1268,58]]){
 for(let j=-r;j<=r;j++){
  const w=Math.ceil(Math.sqrt(r*r-j*j))
  const a=((y+j)*width+x-w-3)*3,b=a+(2*w+6)*3
  for(let i=a+3;i<b;i+=3)for(let k=0;k<3;k++){
   const u=(i-a)/(b-a)
   data[i+k]=Math.round(data[a+k]*(1-u)+data[b+k]*u)
  }
 }
}
await fs.mkdir('.local/ga-textures/pa23',{recursive:true})
await sharp(data,{raw:{width,height,channels:3}}).png().toFile('.local/ga-textures/pa23/civil.png')
// The R44 source has a fixed national flag on both sides of the black boom.
// Repeat the adjacent dark finish so the live tail can belong to any country.
const buffer=await sharp('.local/fgaddon/R44/Models/texture.png').removeAlpha().raw().toBuffer({resolveWithObject:true})
if(buffer.info.width!==2048||buffer.info.height!==2048)throw Error('R44 UV dimensions changed')
for(const [x,y,step]of [[1443,265,-80],[555,710,80]]){
 for(let j=0;j<48;j++)for(let i=0;i<64;i++){
  const p=((y+j)*2048+x+i)*3
  for(let n=0;n<3;n++)buffer.data[p+n]=buffer.data[p+3*step+n]
 }
}
await fs.mkdir('.local/ga-textures/r44',{recursive:true})
await sharp(buffer.data,{raw:{width:2048,height:2048,channels:3}}).png().toFile('.local/ga-textures/r44/texture.png')
