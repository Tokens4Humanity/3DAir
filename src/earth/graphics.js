// Release GPU objects while the old context is still lost. Waiting until
// restoration would give their disposal handlers a different WebGL context.
// Retain CPU attributes, image sources, transforms and the active flight.
export function releaseMeshes(scene){
 const resources=new Set()
 scene.traverse(node=>{
  if(node.geometry)resources.add(node.geometry)
  if(node.shadow?.map)resources.add(node.shadow.map)
  if(!node.material)return
  for(const material of [node.material].flat()){
   resources.add(material)
   for(const value of Object.values(material))if(value?.isTexture)resources.add(value)
  }
 })
 for(const item of resources)item.dispose()
}

export function releaseGraphics({aircraft,atmo,nearby,overview,scene,surface}){
 scene.dispose()
 surface?.releaseGraphics()
 releaseMeshes(aircraft.scene)
 aircraft.env.dispose()
 if(aircraft.skyReflections){
  releaseMeshes(aircraft.skyReflections.source)
  aircraft.skyReflections.filter.dispose()
  aircraft.skyReflections=null
 }
 atmo.shadow.target.dispose()
 atmo.shadow.coat.dispose()
 atmo.shadow.serial=null
 atmo.night.lights.texture?.dispose()
 atmo.night.roads.texture?.dispose()
 atmo.water.surface?.dispose()
 for(const get of Object.values(atmo.volume.uniforms))get().dispose()
 for(const slot of nearby.slots){
  slot.target.dispose()
  slot.shown=false
 }
 overview?.marker.target.dispose()
}
