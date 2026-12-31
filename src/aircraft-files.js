// GitHub includes the complete web fleet. Detect a partial checkout before
// attempting to render a missing mesh or one of its companion files.
const tables = import.meta.glob(['./archive-fittings.json','./fan-geometry.json','./landing-gear-index.json'],{eager:true,import:'default'})
export const fittings = tables['./archive-fittings.json'] || {}
export const inlets = tables['./fan-geometry.json'] || {}
export const gearKits = tables['./landing-gear-index.json'] || {}
const installed = new Set(import.meta.env.AIRCRAFT_FILES)
export const hasLibrary = Object.keys(tables).length===3 && installed.size>0
export function availableModel(v){
 return hasLibrary && installed.has(v.detail ? 'fleet/'+v.detail.path : 'models/'+v.key+'.glb')
}
