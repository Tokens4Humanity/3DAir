import {LoadingManager} from 'three'
import {TilesRenderer} from '3d-tiles-renderer/three'
import {GoogleCloudAuthPlugin} from '3d-tiles-renderer/core/plugins'
import {DRACOLoader} from 'three/addons/loaders/DRACOLoader.js'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import decoder from 'three/examples/jsm/libs/draco/gltf/draco_decoder.wasm?url'
import wrapper from 'three/examples/jsm/libs/draco/gltf/draco_wasm_wrapper.js?url'
import {PhotoSurface} from './photo.js'

export function googleSurface(key,events){
 if(!key)throw Error('Photographic scenery is not configured')
 const tiles=new TilesRenderer()
 const local=new LoadingManager()
 local.setURLModifier(url=>url.endsWith('.wasm')?decoder:wrapper)
 const draco=new DRACOLoader(local).setWorkerLimit(2)
 tiles.manager.addHandler(/\.(glb|gltf)$/i,new GLTFLoader(tiles.manager).setDRACOLoader(draco))
 tiles.registerPlugin(new GoogleCloudAuthPlugin({apiToken:key,useRecommendedSettings:false}))
 return new PhotoSurface(tiles,{...events,dispose:()=>draco.dispose()})
}
