import {NodeIO} from '@gltf-transform/core'
import fs from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
const root='public/materials/kits'
await fs.mkdir(root,{recursive:true})
const hd=JSON.parse(await fs.readFile('public/data/detail.json'))
const sources={}
async function airliner(id,slot){
 const p=path.join('public/fleet',hd.aircraft[id].path)
 const doc=JSON.parse(await fs.readFile(p))
 return fs.readFile(path.join(path.dirname(p),doc.images[slot].uri))
}
async function ordinary(key,index=0){
 const model=await new NodeIO().read('public/models/'+key+'.glb')
 const images=new Set(model.getRoot().listMaterials().filter(m=>m.getExtras().paint||m.getExtras().channel).map(m=>m.getBaseColorTexture()).filter(Boolean))
 return [...images][index].getImage()
}
async function template(name,source,buffer,width,clean){
 const {data,info}=await sharp(buffer).flatten({background:'white'}).resize(width).removeAlpha().raw().toBuffer({resolveWithObject:true})
 const {height:h,width:w,channels}=info
 if(channels!==3)throw Error('RGB expected')
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=(y*w+x)*3
  const shade=clean?.(x/w,y/h,data[i],data[i+1],data[i+2])
  if(shade!=null)for(let k=0;k<3;k++)data[i+k]=shade
 }
 const file=await sharp(data,{raw:info}).webp({quality:97,alphaQuality:100,effort:4,smartSubsample:true}).toFile(root+'/'+name+'.webp')
 sources[name]={source,width:w,height:h,bytes:file.size}
}
await template('a20n','A320 unpainted fuselage via FlightGear / FR24',await ordinary('a320'),2048,(x,y,r,g,b)=>y<.39?Math.min(255,(r+g+b)*.38):null)
await template('a321','A321neo panel detail via LiveSFO, a21n-delta',await airliner('a21n-delta',3),4096,(a,b,r,g,v)=>{
 const x=a*630,y=b*630
 if(y<240){
  if(y>32&&y<58&&x>85&&x<174||y>45&&y<60&&x>447&&x<494||y>161&&y<184&&x>455&&x<547||y>165&&y<184&&x>135&&x<185)return 255
  if(v-r>10&&y>80&&y<117||v-r>10&&y>196&&y<235)return 255
 }else if(y>474&&x>55&&x<571||y>234&&y<373&&(x>13&&x<236||x<617&&x>382))return 255
})
await template('b738','Boeing 737-800 paint kit via FlightGear / FR24',await ordinary('b738'),2048,(x,y,r,g,b)=>y<.63&&Math.min(r,g,b)>185?Math.min(255,(r+g+b)*.36):null)
await template('b38m','Boeing 737 MAX paint kit via REXO-77',await ordinary('b38m'),4096)
await template('leap','CFM LEAP-1B engine paint kit via REXO-77',await ordinary('b38m',1),2048)
await template('b78','Boeing 787-8 wing surface via LiveSFO, b788-zipair',await airliner('b788-zipair',0),4096,(x,y)=>y<.34||x>.755&&y<.49?255:null)
await fs.writeFile(root+'/index.json',JSON.stringify({notice:'Derived exterior templates. Removed airline-specific artwork and normalized the base color. See the aircraft catalog, fleet credits and GPL notices in the viewer for licensing and sources.',sources},null,2)+'\n')
