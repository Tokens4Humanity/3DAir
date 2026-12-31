import {meanSeaLevel} from 'egm96-universal'
import fs from 'node:fs/promises'
const cells=JSON.parse(await fs.readFile('.local/inspect/places-source.json'))
const dir='public/data/landmarks/'
await fs.mkdir(dir,{recursive:true})
const manifest={sources:['https://download.geonames.org/export/dump/allCountries.zip','https://ourairports.com/data/'],credit:'GeoNames, CC BY 4.0, filtered terrain and place names. OurAirports, public domain.',key:'kind, lat, lon, MSL metres, label, rank, ellipsoid metres',cells:{}}
for(let [k,entries] of Object.entries(cells)){
 const out=entries.map(e=>e.concat(e[3]==null?null:Math.round(e[3]+meanSeaLevel(e[1],e[2]))))
 manifest.cells[k]=out.length
 const src=JSON.stringify(out),dest=dir+k+'.json'
 if(await fs.readFile(dest,'utf8').catch(()=>null)!==src)await fs.writeFile(dest,src)
}
await fs.writeFile(dir+'index.json',JSON.stringify(manifest))
console.log('regions',Object.keys(cells).length)
