// OSM land polygons, rasterized separately from the map. A 2° square
// around the plane holds only the four 1° cells that intersect this area.
const col=x=>(x%360+360)%360
export const cellSize=2048
export function shoreGrid(lon,lat){
 const x=col(Math.round(lon)+180),y=Math.max(1,Math.min(179,90-Math.round(lat)))
 const cells=[]
 for(let j=0;j<2;j++)for(let i=0;i<2;i++){
  const c=col(x+i-1),r=y+j-1
  cells.push({x:c,y:r,id:c+'-'+r,offset:j*cellSize*cellSize*2+i*cellSize})
 }
 return {id:x+'-'+y,lon:x-180,lat:90-y,cells}
}
// Decode one-bit land records. The shader needs the complementary sea
// fraction, filtered across the same coastline at several scales.
export async function makeWaterMask(grid,index,read){
 if(index.size!==cellSize)throw Error('Incorrect coastline resolution')
 const codes=grid.cells.map(c=>index.rows[c.y]?.[c.x])
 if(codes.every(k=>k==='l'))return {kind:'land'}
 if(codes.every(k=>k==='s'))return {kind:'sea'}
 const size=cellSize*2,mask=new Uint8Array(size*size)
 await Promise.all(grid.cells.map(async({offset,id},i)=>{
  const k=codes[i]
  if(k==='l')return
  if(k!=='c'&&k!=='s')throw Error('Missing shoreline data')
  const src=k==='c'?await read(id):null
  if(src&&src.length!==cellSize*cellSize/8)throw Error('Invalid shoreline data')
  let b=0
  for(let y=0;y<cellSize;y++){
   let p=offset+y*size
   if(!src){mask.fill(255,p,p+cellSize);continue}
   for(let x=0;x<cellSize;x+=8){
    const value=src[b++]
    for(let bit=128;bit;bit>>=1)mask[p++]=value&bit?0:255
   }
  }
 }))
 return {kind:'coast',mask}
}
