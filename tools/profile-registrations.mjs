import {chromium} from 'playwright'
import fs from 'node:fs/promises'
import {identity} from '../src/catalog.js'
const read=async s=>JSON.parse(await fs.readFile(s))
const library=await read('public/data/catalog.json')
const {flights}=await read('.local/inspect/ny.json')
const profiles=await read('.local/livesfo/library/sfo-aircraft-library/assets/airliners/reference-jet-profiles.json')
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--ignore-gpu-blocklist','--use-angle=metal']})
const page=await browser.newPage({viewport:{width:980,height:420}})
try{
await page.goto('http://127.0.0.1:5183/tests/inspect.html')
await page.waitForFunction(()=>window.show!=null)
for(const call of ['EJA411','EJA716','N90RG']){
 const f=flights.find(p=>p.call===call)
 const id=identity(f,library)
 const [x,y,z,length,r]=profiles[id.key].engine
 console.log(call,id.coat,f.reg,[x,y,z,length,r])
 for(const sign of [-1,1]){
  const data=await page.evaluate(async({f,id,sign,x,y,z,length,r})=>{
   const a=window.inspectAircraft
   if(sign===-1)await a.load(f,id)
   const target=a.body.position.clone()
   target.x+=sign*y;target.y+=z;target.z+=x+.34*length
   a.camera.position.copy(target);a.camera.position.x+=sign*r*10
   a.camera.lookAt(target);a.camera.fov=17;a.resize(innerWidth,innerHeight,1)
   a.renderer.render(a.scene,a.camera)
   return a.lettered
  },{f,id,sign,x,y,z,length,r})
  if(!data)throw Error('Missing number')
  await page.screenshot({path:'.local/qa/'+call+'_'+sign+'.png'})
 }
}
}finally{await browser.close()}
