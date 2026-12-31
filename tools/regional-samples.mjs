/** One request per named region, only on explicit invocation. QA files do not
 * ship with the application. Do not mix them into the live or replay feed. */
import fs from 'node:fs/promises'
import path from 'node:path'
const locations={london:[51.48,-.35],tokyo:[35.56,139.87],sfo:[37.64,-122.22],alps:[46.8,8.2],sydney:[-33.91,151.18],brasil:[-23.49,-46.54],dubai:[25.25,55.38],singapore:[1.36,103.98],ny:[40.67,-73.82],atl:[33.7,-84.4]}
const dir='.local/inspect/regions'
await fs.mkdir(dir,{recursive:true})
for(const city of process.argv.slice(2)){
 if(!Object.hasOwn(locations,city))throw Error('Unknown region')
 const filename=path.join(dir,city+'.json')
 if(await fs.stat(filename).catch(()=>false))continue
 const [lat,lon]=locations[city]
 const resp=await fetch('http://127.0.0.1:5183/api/traffic?'+new URLSearchParams({lat,lon,r:250}))
 const data=await resp.json()
 if(!resp.ok){console.error(city,resp.status,data.error);process.exitCode=1;break}
 if(!Number.isFinite(data.now)||!Array.isArray(data.flights))throw Error('No traffic data')
 console.log(city,new Date(data.now).toISOString(),data.flights.length)
 await fs.writeFile(filename,JSON.stringify(data))
 await new Promise(resolve=>setTimeout(resolve,1300))
}
