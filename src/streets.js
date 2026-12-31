// z11 Web Mercator, three neighbouring tiles on each axis. A single texel
// subtends about 11 m at 41° N. Only the independent open vector layer is
// used to distribute lights. Terrain imagery never feeds this process.
export const cellSize=1344,streetWidth=cellSize*3
export function streetGrid(lon,lat){
 if(Math.abs(lat)>84.8)return null
 const x=(lon/360+.5)*2048
 const y=(.5-Math.asinh(Math.tan(lat*Math.PI/180))/(2*Math.PI))*2048
 const col=Math.floor(x)%2048,row=Math.floor(y)
 return {x,y,col,row,id:col+'-'+row}
}
export function inGrid(a,b){
 return !!a&&!!b&&Math.abs((b.x-a.col-.5+3072)%2048-1024)<.62&&Math.abs(b.y-a.row-.5)<.62
}
export function drawStreets(data,lines,i,j,grid){
 const size=streetWidth,n=cellSize,scale=n/4096
 const metres=40075016.69/(2048*n*Math.cosh(Math.PI*(1-(grid.row+j+.5)/1024)))
 const dx=(i+1)*n,dy=(j+1)*n
 const stamp=(x,y,ch,r,amount)=>{
  const left=Math.max(0,Math.floor(x-r)),right=Math.min(n-1,Math.floor(x+r))
  const top=Math.max(0,Math.floor(y-r)),bot=Math.min(n-1,Math.floor(y+r))
  const s=1/(r*r)
  for(let b=top;b<=bot;b++)for(let a=left;a<=right;a++){
   const k=((dy+b)*size+(dx+a))*2+ch
   const u=a+.5-x,v=b+.5-y
   const strength=amount*Math.max(0,1-s*(u*u+v*v))
   if(strength>data[k])data[k]=Math.round(strength)
  }
 }
 for(let p=0;p<lines.length;){
  const count=lines[p++],type=lines[p++]
  if(count<2||p+2*count>lines.length||type<1||type>4)throw Error('Invalid segment')
  let x=lines[p++]*scale,y=lines[p++]*scale
  const gap=(type===4?54:type===3?66:92)/metres
  let seed=((Math.round(x/scale)*983+Math.round(y/scale)*319+19)>>>0)
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  const lit=.47+.53*random()
  let light=gap*random()
  for(let m=1;m<count;m++){
   const u=lines[p++]*scale,v=lines[p++]*scale
   const length=Math.hypot(u-x,v-y)
   if(!length)continue
   const vx=(u-x)/length,vy=(v-y)/length
   for(let s=0;s<length;s+=.57)stamp(x+vx*s,y+vy*s,0,.81+.19*type,(29+39*type)*lit)
   for(;light<length;light+=gap*(.85+.29*random())){
    const shift=(random()>.5?-1:1)*.34
    stamp(x+vx*light+vy*shift,y+vy*light-vx*shift,1,.91+type*.084,(166+21*type)*(.57+.43*random())*lit)
   }
   light-=length;x=u;y=v
  }
 }
}
