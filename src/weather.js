import {clamp,greatCircle} from './motion.js'
// The station reports the bottom and the sky coverage of each layer.
// Tops, local texture and the vertical humidity profile remain estimates.
const fraction={FEW:.19,SCT:.44,BKN:.75,OVC:1,OVX:1}
export function localReport(observations,f,time){
 let best,score=Infinity
 for(const m of observations){
  const age=time-m.at
  if(age<0||age>5400000)continue
  const dist=greatCircle(f,m).km
  const cost=dist+age/600000
  if(dist<45&&cost<score){best={...m,dist};score=cost}
 }
 return best
}
export function closestForecast(regional,f){
 if(!regional?.length)return null
 return regional.reduce((a,b)=>Math.abs(a.at-f.at)<Math.abs(b.at-f.at)?a:b)
}
export function conditions(data,report){
 const v=data?.current||{},base=Math.max(0,(data?.elevation||0)/1000)
 const fallbacks=[
  {bottom:base+.76,radius:.79,amount:(v.cloud_cover_low||0)/100},
  {bottom:4.12+base*.35,radius:.68,amount:(v.cloud_cover_mid||0)/100},
  {bottom:10.33,radius:.87,amount:(v.cloud_cover_high||0)/100}
 ]
 let visibility=(v.visibility??48000)/1000
 const w={angle:v.wind_direction_10m||0,speed:(v.wind_speed_10m||0)/3600}
 const decks=fallbacks.slice(),extra=[]
 if(report){
  const observed=report.layers.map(({cover,ft})=>{
   const bottom=(report.elevation+ft*.3048)*.001
   const band=ft<6600?0:ft<20000?1:2
   return {bottom,band,amount:fraction[cover],radius:[.29,.49,.59][band]*(.55+fraction[cover]*.65)}
  })
  // Preserve the reported gaps between layers. Do not invent a cloud deck
  // below a reported ceiling or assume CLR rules out high cirrus.
  const ceiling=observed.at(-1)?.bottom
  for(let i=0;i<3;i++){
   const layers=observed.filter(d=>d.band===i)
   if(layers.length){
    decks[i]=layers[0]
    extra.push(...layers.slice(1))
   }else if((i===0&&report.clear)||fallbacks[i].bottom<ceiling)decks[i]={...fallbacks[i],amount:0}
  }
  for(const [i,d] of observed.entries()){
   const next=observed[i+1]
   if(next)d.radius=Math.min(d.radius,Math.max(.052,(next.bottom-d.bottom)*.47))
  }
  if(report.visibility!=null)visibility=report.minimum?Math.max(visibility,report.visibility*.001):Math.max(.2,report.visibility*.001)
  if(report.kt!=null){w.angle=report.direction;w.speed=report.kt*.000514444}
 }
 while(extra.length<2)extra.push({bottom:1,radius:.35,amount:0,band:0})
 const layers=decks.concat(extra.slice(0,2))
 return {base,visibility,wind:w.angle*Math.PI/180,speed:w.speed,centers:layers.map(d=>d.bottom+d.radius),depths:layers.map(d=>d.radius),
   density:layers.map(d=>clamp(d.amount,0,1)),type:extra.slice(0,2).map(d=>d.band)}
}
