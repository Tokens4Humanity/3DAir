import {clamp} from './motion.js'
import {sceneryMode} from './flight-display.js'
const oneOf=(n,values,fallback)=>values.includes(n)?n:fallback
// Continue with optical zoom once the camera reaches the exterior safety radius.
export const safeRadius=.41, maxZoom=32, maxDetail=96
// Wider coverage is opt-in per flight and never changes the next selection.
export const defaultGlobeScale=1
export function lens(z){return {radius:Math.max(safeRadius,z),power:Math.max(1,safeRadius/z)}}
export function detailLimit(z){return Math.min(maxDetail,maxDetail/lens(z).power)}
export const presets={front:[-52,8,1],side:[-89,5,1.12],tail:[-153,11,1.05],above:[-179,84,1.45]}
export function readView(q){
 const number=(k,min,max)=>q.has(k)&&q.get(k)!==''&&Number.isFinite(+q.get(k))?clamp(+q.get(k),min,max):undefined
 const pose=oneOf(q.get('view'),Object.keys(presets),'front')
 const cam=presets[pose]
 const a=number('bearing',-180,180)??cam[0]
 const e=number('elevation',-32,88)??cam[1]
 const z=number('zoom',1/maxZoom,7)??cam[2]
 const anchor=q.has('anchor')?q.get('anchor').split(',').map(Number):null
 const target=(q.get('focus')||'').split(',').map(Number)
 const focus=target.length===3&&target.every(v=>Number.isFinite(v)&&Math.abs(v)<65)?target:null
 return {pose,cam:{a,e,z},anchor,focus,power:focus?number('power',1,detailLimit(z))??Math.min(6,detailLimit(z)):1,names:q.get('names')==='1',nearby:q.get('traffic')!=='off',clouds:q.get('weather')!=='off',water:q.get('water')!=='off',paint:q.get('paint')!=='off',
  globeScale:q.get('globeRadius')==='2'?2:defaultGlobeScale,
  lighting:oneOf(q.get('sun'),['day','golden','night'],'local'),
  scenery:sceneryMode(q.get('engine'),q.get('terrain')),paused:q.get('pause')==='1'}
}
export function flightParams(a){
 const q=new URLSearchParams()
 const f=a.track.current
 if(a.replay){
  q.set('replay',a.replay[0].call);q.set('t',String(Math.round(a.ms/100)/10))
  if(a.paused)q.set('pause','1')
 }else q.set('flight',f.id)
 return q
}
export function encodeView(a,w){
 const q=flightParams(a)
 if(w.atmo.lighting!=='local')q.set('sun',w.atmo.lighting)
 if(!a.replay&&w.nearby?.enabled===false)q.set('traffic','off')
 if(w.names?.enabled)q.set('names','1')
 if(!w.atmo.enabled)q.set('weather','off')
 if(w.atmo.water?.enabled===false)q.set('water','off')
 if(w.aircraft.hasPaint&&!w.aircraft.painted)q.set('paint','off')
 if(w.engine){
  q.set('engine',w.engine)
  q.set('resolution',w.resolution)
 }
 if(sceneryMode(w.engine,w.mode)==='terrain')q.set('terrain','terrain')
 if(w.overview?.radiusScale===2)q.set('globeRadius','2')
 const {a:bearing,e,z}=w.target
 const angle=((bearing%360+540)%360)-180
 const preset=Object.entries(presets).find(([,v])=>v[0]===angle&&v[1]===e&&v[2]===z)
 if(preset){
  if(preset[0]!=='front')q.set('view',preset[0])
 }else{
  q.set('bearing',angle.toFixed(2));q.set('elevation',e.toFixed(2));q.set('zoom',z.toFixed(6))
 }
 if(w.wheel?.point)q.set('anchor',w.wheel.point.toArray().map(v=>v.toFixed(5)).join(','))
 if(w.focusPoint){
  q.set('focus',w.focusPoint.toArray().map(v=>v.toFixed(3)).join(','))
  q.set('power',w.power.toFixed(2))
 }
 return q
}
