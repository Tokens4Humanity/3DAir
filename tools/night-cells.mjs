// Convert georeferenced 8-bit Black Marble radiance imagery to lossless
// single-channel 5-degree cells. Never resample or infer missing light data.
import fs from 'node:fs/promises'
import sharp from 'sharp'
import {gzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
const dest='public/data/night'
await fs.mkdir(dest,{recursive:true})
const origins=JSON.parse(await fs.readFile('.local/marble/origin.json'))
const info={title:'Black Marble 2016, grayscale, full resolution',credit:'NASA Earth Observatory. VIIRS on Suomi NPP, NASA and NOAA.',source:'https://science.nasa.gov/earth/earth-observatory/earth-at-night/maps/',origins,
 projection:'Plate carrée, NW origin -180,90, 240 samples per degree. Each file is a gzip-compressed row-major 1200 by 1200 grid of unsigned bytes. Dark cells omitted.',cells:{}}
const hash=data=>createHash('sha256').update(data).digest('hex')
const n=1200
const tile=Buffer.allocUnsafe(n*n),zero=Buffer.alloc(n*n)
for(const src of origins){
 const raw=await fs.readFile('.local/marble/'+src.id+'.tif')
 if(src.sha256!==hash(raw))throw Error('Source changed')
 const col='ABCD'.indexOf(src.id[0])*18,row=(+src.id[1]-1)*18
 const {data,info:m}=await sharp(raw,{limitInputPixels:21600**2}).extractChannel(0).raw().toBuffer({resolveWithObject:true})
 if(m.width!==21600||m.height!==21600||m.channels!==1)throw Error('Grid changed')
 for(let j=0;j<18;j++)for(let i=0;i<18;i++){
  for(let k=0;k<n;k++){
   const p=(j*n+k)*m.width+i*n
   data.copy(tile,k*n,p,p+n)
  }
  if(tile.equals(zero))continue
  const key=(col+i)+'-'+(row+j)
  const bytes=gzipSync(tile,{level:6})
  await fs.writeFile(dest+'/'+key+'.bin',bytes)
  info.cells[key]=hash(tile).slice(0,20)
 }
 console.log(src.id,Object.keys(info.cells).length)
}
await fs.writeFile(dest+'/index.json',JSON.stringify(info))
