import {Resvg} from '@resvg/resvg-js'
import fs from 'node:fs/promises'
import {createHash} from 'node:crypto'
import sharp from 'sharp'
const root='assets/materials/marks/',out='public/marks/'
const src=JSON.parse(await fs.readFile(root+'origins.json'))
await fs.mkdir(out,{recursive:true})
const credits={}
for(const [id,entry] of Object.entries(src)){
 const svg=await fs.readFile(root+id+'.svg')
 if(createHash('sha256').update(svg).digest('hex')!==entry.sha256)throw Error(id+' checksum mismatch')
 if(/<script|<image|href\s*=\s*['"](?:\/|[a-z]+:)/i.test(svg.toString()))throw Error('External reference in '+id)
 const rendered=new Resvg(svg,{fitTo:{mode:'width',value:2048}}).render()
 const {data,info}=await sharp(rendered.asPng()).ensureAlpha().raw().toBuffer({resolveWithObject:true})
 const {width:w,height:h}=info
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=(y*w+x)*4
  // Isolate lettering from flat backgrounds and remove secondary slogans.
  if(id==='airasia'){
   data[i+3]=Math.min(255,Math.max(0,Math.round((data[i+1]-29)*255/226)))
   data[i]=data[i+1]=data[i+2]=255
  }
  if(id==='airasia2')data[i+3]=Math.min(data[i+3],255-data[i+1])
  if(id==='gol'&&y>.82*h||id==='clx'&&y>.646*h)data[i+3]=0
 }
 const raw={width:w,height:h,channels:4}
 const variants={tui:{symbol:[0,.59]},ewg:{symbol:[.747,1],title:[0,.75]},tra:{symbol:[0,.20],title:[.20,1]},azul:{flag:[.708,1],word:[0,.675]},latam:{symbol:[0,.17],title:[.17,1]},jetstar:{star:[.70,1]},solaseed:{symbol:[.775,1],title:[0,.77]},clx:{symbol:[0,.24],title:[.24,1]}}
 const outputs=[]
 for(const [suffix,area] of Object.entries({'':[0,1],...variants[id]})){
  const x=Math.floor(area[0]*w),width=Math.ceil(area[1]*w)-x
  const name=[id,suffix].filter(Boolean).join('-')+'.webp'
  const pixels=Buffer.from(data)
  if(id==='jetstar'&&suffix==='star')for(let i=0;i<pixels.length;i+=4)if(pixels[i]<128)pixels[i+3]=0
  const layer=await sharp(pixels,{raw}).extract({left:x,top:0,width,height:h}).png().toBuffer()
  const file=await sharp(layer).trim({threshold:2}).webp({lossless:true,effort:4}).toFile(out+name)
  outputs.push(name)
  console.log(name,file.width,file.height)
 }
 credits[id]={...entry,outputs}
}
// Adapt small tail and title elements from the open FlightGear paint kits.
// Original artwork, commit IDs, file paths and licenses remain in the catalog.
const library=JSON.parse(await fs.readFile('public/data/catalog.json'))
for(const [id,key,op,left,top,width,height] of [
 ['crane','b789','JAL',66,104,161,142],['wau','b744','MAS',798,744,240,172],['malaysia','a380','MAS',494,822,525,67]
]){
 const input=await fs.readFile('public/paint/'+key+'/'+op+'.webp')
 const {data,info}=await sharp(input).extract({left,top,width,height}).ensureAlpha().raw().toBuffer({resolveWithObject:true})
 for(let i=0;i<data.length;i+=4){
  const r=data[i],g=data[i+1],b=data[i+2]
  const pen=id==='crane'?[206,14,42]:id==='wau'?(r>b?[218,14,41]:[8,43,113]):[8,48,100]
  let opacity=id==='crane'?(r-g)/187:id==='wau'?(Math.max(r,b)-g)/143:(b-r)/75
  const x=i/4%width,y=Math.floor(i/4/width)
  if(id==='wau'&&(x+y*1.6<108&&b>r||x+y*.6>271&&b>r||g>75&&r<135))opacity=0
  if(id==='malaysia'&&y>49&&(x<108||x>189))opacity=0
  data[i+3]=Math.min(255,Math.max(0,Math.round((opacity-.04)*281)))
  for(let n=0;n<3;n++)data[i+n]=pen[n]
 }
 const layer=await sharp(data,{raw:info}).png().toBuffer()
 const name=id+'.webp'
 await sharp(layer).trim({threshold:8}).webp({lossless:true}).toFile(out+name)
 const v=library.paint[key][op]
 credits[id]={designation:'GPLv2 FlightGear livery. Cropped, separated by color and retinted. Trademarks belong to the carrier.',source:v.source,commit:library.sources[v.source],file:v.path,sourceIndex:'/data/catalog.json',license:'/models/GPL-2.0.txt',outputs:[name]}
}

await fs.writeFile(out+'credits.json',JSON.stringify({notice:'Carrier marks are used to identify aircraft. Each source page records its author and designation. Trademarks belong to the respective owners. These files are cropped and rasterized for this independent viewer. Color, orientation, airline text, registration and placement are selected in the browser. The paint schemes are illustrative.',artwork:credits},null,2)+'\n')
