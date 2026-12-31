/** Build the undercoats only. Strip sample registrations and apply them to the
 * selected airframe in the browser in src/regional-paint.js. */
import fs from 'node:fs/promises'
import path from 'node:path'
import {createHash} from 'node:crypto'
import sharp from 'sharp'
import {NodeIO} from '@gltf-transform/core'
const read=async s=>JSON.parse(await fs.readFile(s))
const file='public/data/catalog.json',lib=await read(file),hd=await read('public/data/detail.json')
const identity=async (k,op,source,rgba,coat,notes)=>{
 const filename='public/paint/'+k+'/'+op+'.webp'
 await fs.mkdir(path.dirname(filename),{recursive:true})
 const out=await sharp(rgba).webp({quality:98,effort:5}).toFile(filename)
 const id='regional-'+k+'-'+op
 lib.repositories[id]=source
 lib.sources[id]=createHash('sha1').update(rgba).digest('hex')
 lib.paint[k][op]={source:id,width:out.width,height:out.height,coat,notes}
}
const model=await new NodeIO().read('public/models/e145.glb')
const erj=model.getRoot().listMaterials().find(m=>m.getExtras().paint).getBaseColorTexture().getImage()
await identity('e145','AAL',lib.repositories['ERJ145-DAL'],erj,'eagle145','Repaint of the neutral FlightGear exterior using 3Dair vector artwork')
const shell=await fs.readFile('public/paint/crj700/ASH.webp')
for(const op of ['AAL','UAL'])await identity('crj700',op,'https://github.com/FGMEMBERS/CRJ700-family/tree/'+lib.sources['CRJ700-family']+'/Models/Liveries/CRJ700',shell,'crj','3Dair paint on CRJ700-family wing, fan and inlet details. Replaces historic markings.')
for(const [op,key] of [['AAL','e75l-american'],['UAL','e75l-united']]){
 const manifest=path.resolve('public/fleet',hd.aircraft[key].path)
 const data=await read(manifest)
 const map=path.resolve(path.dirname(manifest),data.images[1].uri)
 const original=await fs.readFile(map)
 const note='LiveSFO corresponding paint '+key+' adapted for the E-Jet family by 3Dair. Original resolution preserved.'
 // The delivery base uses the same normalized UV coordinates, independently
 // of the author's bitmap aspect ratio. Correct lettering during instantiation.
 for(const k of ['e170','e175']){
  if(k==='e175'&&op==='UAL')continue
  await identity(k,op,'https://github.com/LiveSFO/fleet-source/releases/tag/index-2026-12-25',original,'ejet',note)
 }
}
await fs.writeFile(file,JSON.stringify(lib))
