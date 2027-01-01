import {Select} from './select.js'
import {engines,resolutions} from './flight-display.js'

const $=id=>document.getElementById(id)
const light=[['local','Flight time'],['day','Daylight'],['golden','Golden hour'],['night','Night']]
const edges=[['auto','Auto'],['4','Always 4×']]
const surfaces=[['photo','Google 3D'],['terrain','Terrain + buildings']]

// Keep map controls and Layers in sync. Only explicit choices are persisted.
export function displayControls(display,{engine,resolution,scenery,lighting,edge}){
 const field=(id,label,options,change)=>new Select($(id),label,options,change)
 const engineFields=['engine','flightEngine'].map(id=>field(id,'Engine',engines,engine))
 const resolutionFields=['resolution','flightResolution'].map(id=>field(id,'Resolution',resolutions,resolution))
 const surface=field('scenery','Scenery',surfaces,scenery)
 const lights=field('lighting','Sunlight',light,lighting)
 const samples=field('edges','Terrain edges',edges,edge)
 function sync(world){
  for(const field of engineFields)field.set(display.engine)
  for(const field of resolutionFields)field.set(display.resolution)
  $('sceneryChoice').hidden=display.engine!=='cesium'
  surface.set(display.mode)
  if(world){
   samples.set(world.fullEdges?'4':'auto')
   lights.set(world.atmo?.lighting??'local')
  }
 }
 sync()
 $('displayControls').hidden=false
 return {sync}
}
