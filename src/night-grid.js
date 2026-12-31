// Both independent datasets use square 5° cells, the first row at the north.
// A sliding 3-by-3 window gives a continuous 15° field across the date line.
const n=1200
export const atlasWidth=n*3
const wrap=x=>(x%72+72)%72
export function nightWindow(lon,lat){
 const x=wrap(Math.floor((lon+180)/5)),y=Math.max(0,Math.min(35,Math.floor((90-lat)/5)))
 const tiles=[]
 for(let j=-1;j<2;j++)for(let i=-1;i<2;i++){
  if(y+j<0||y+j>35)continue
  tiles.push({key:wrap(x+i)+'-'+(y+j),offset:((j+1)*atlasWidth+i+1)*n*2})
 }
 return {id:x+'-'+y,lon:5*x-177.5,lat:87.5-5*y,tiles}
}
export async function makeNightAtlas(grid,maps,read){
 const pixels=new Uint8Array(atlasWidth*atlasWidth*2)
 await Promise.all(grid.tiles.map(async({key,offset})=>{
  const coast=maps.coasts.cells[key],glow=maps.night.cells[key]
  if(!glow||coast===0)return
  const [values,land]=await Promise.all([read('night',key),coast===255?null:read('coasts',key)])
  if(values.length!==n*n||land&&land.length!==n*n)throw Error('Incorrect night cell size')
  for(let y=0;y<n;y++){
   let p=offset+2*atlasWidth*y,k=y*n
   for(let x=0;x<n;x++,k++){
    pixels[p++]=values[k]
    pixels[p++]=land?land[k]:255
   }
  }
 }))
 return pixels
}
