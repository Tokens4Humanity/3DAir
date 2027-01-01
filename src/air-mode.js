// The satellite map and phone replays have no dependency on the flight
// renderer. Only load its WebGL, sound and 3D model code on supported devices.
export {availableModel} from './aircraft-files.js'
export {EngineAudio} from './engine-audio.js'
export {FlightWorld,prepareCesium} from './world.js'
export {TilePanel} from './tile-panel.js'

const style=document.createElement('link')
style.rel='stylesheet'
style.href='/cesium/Widgets/widgets.css'
document.head.prepend(style)
