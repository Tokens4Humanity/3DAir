// Treat the monochrome surface scan as a scalar source for the material
// shader. Remove broad baked light, then form periodic bands in both axes.
import sharp from 'sharp'
import fs from 'node:fs/promises'
import assert from 'node:assert/strict'
const {data,info:{width:n,height}}=await sharp('assets/materials/clearcoat.png').greyscale().raw().toBuffer({resolveWithObject:true})
assert.equal(n,height)
const border=n/8,edge=n-border
const slow=await sharp('assets/materials/clearcoat.png').greyscale().blur(14).raw().toBuffer()
const fine=await sharp('assets/materials/clearcoat.png').greyscale().blur(.85).raw().toBuffer()
const sample=(x,y)=>(fine[y*n+x]-slow[y*n+x])
function band(x){
 if(x>=border)return [[x,1]]
 const u=x/border,a=u*u*(3-2*u)*Math.PI/2
 return [[x+edge,Math.cos(a)],[x,Math.sin(a)]]
}
const out=Buffer.alloc(edge*edge)
let energy=0,dx=0,dy=0,sx=0,sy=0
for(let y=0;y<edge;y++)for(let x=0;x<edge;x++){
 let v=0
 for(const [i,wx] of band(x))for(const [j,wy] of band(y))v+=sample(i,j)*wx*wy
 const k=y*edge+x
 out[k]=Math.max(1,Math.min(254,Math.round(v*2.35+128)))
 energy+=(out[k]-128)**2
 if(x)dx+=Math.abs(out[k]-out[k-1])
 if(y)dy+=Math.abs(out[k]-out[k-edge])
}
for(let i=0;i<edge;i++){
 sx+=Math.abs(out[i*edge]-out[(i+1)*edge-1])
 sy+=Math.abs(out[i]-out[(edge-1)*edge+i])
}
const seam=[sx*(edge-1)/dx,sy*(edge-1)/dy]
assert.ok(seam.every(v=>v>.65&&v<1.38),'Periodic boundary differs excessively from interior')
const rms=Math.sqrt(energy)/edge
assert.ok(rms>15&&rms<80)
await fs.mkdir('public/materials',{recursive:true})
await sharp(out,{raw:{width:edge,height:edge,channels:1}}).toColourspace('b-w').png({compressionLevel:9}).toFile('public/materials/enamel.png')
console.log({edge,rms,seam})
