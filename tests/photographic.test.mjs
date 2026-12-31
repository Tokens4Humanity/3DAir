import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Sphere,Vector3} from 'three'
import {TilesRenderer} from '3d-tiles-renderer/three'
import {viewInSpace,localFrame} from '../src/earth/geodesy.js'
import {PhotoSurface} from '../src/earth/photo.js'

// Use the real renderer for camera registration, cache and scheduling,
// but supply synthetic tile bounds. These tests never request a root.
function setup(){
 const frame=localFrame({lat:0,lon:0},100)
 const flight=new PerspectiveCamera(33,16/9,.5,1e5)
 flight.lookAt(0,0,-1)
 const down=new PerspectiveCamera(120,1,1,1e5)
 down.up.set(0,0,-1);down.position.y=100;down.lookAt(0,0,0)
 const view=viewInSpace(flight,frame),inset=viewInSpace(down,frame)
 const tiles=new TilesRenderer()
 const beacon=(x,y,z)=>({engineData:{boundingVolume:{getSphere:s=>s.copy(new Sphere(
  new Vector3(x,y,z).applyMatrix4(frame.toEarth),2))}}})
 const forward=beacon(0,0,-4500),under=beacon(0,-100,0),corner=beacon(270,-100,270)
 tiles.update=()=>{tiles.visibleTiles=new Set([forward,under,corner])}
 const surface=new PhotoSurface(tiles)
 return {tiles,surface,frame,view,inset,forward,under,corner,
  options:{frame,view,inset,height:720,budget:500e6,now:30,detail:650,progress:1,agl:200}}
}
test('only registered, visible photographic cameras contribute to selection',()=>{
 const {surface,tiles,options,view,inset}=setup()
 surface.update({...options,view:null})
 assert.ok(!tiles.hasCamera(view.camera))
 assert.ok(tiles.hasCamera(inset.camera))
 assert.equal(surface.selection.length,0)
 assert.equal(surface.globe.length,1)
 surface.update(options)
 assert.equal(surface.selection.length,1)
 assert.equal(surface.globe.length,1)
 surface.update({...options,inset:null})
 assert.equal(tiles.cameras.length,1)
 assert.ok(tiles.hasCamera(view.camera))
 assert.equal(surface.globe.length,0)
 surface.dispose()
})
test('photographic holds and tab suspension close only this renderer’s download slots',()=>{
 const {tiles,surface,options}=setup()
 const other=new TilesRenderer()
 const slots=other.downloadQueue.maxJobsPerOrigin
 surface.update({...options,hold:true})
 assert.equal(tiles.downloadQueue.maxJobsPerOrigin,0)
 assert.equal(other.downloadQueue.maxJobsPerOrigin,slots)
 assert.equal(tiles.fetchOptions.cache,'no-store')
 assert.equal(tiles.loadSiblings,false)
 assert.equal(tiles.loadAncestors,false)
 surface.update(options)
 assert.ok(tiles.downloadQueue.maxJobsPerOrigin>0)
 assert.equal(tiles.lruCache.minBytesSize,options.budget)
 surface.suspend()
 assert.equal(tiles.downloadQueue.maxJobsPerOrigin,0)
 surface.dispose()
 other.dispose()
})
test('an unusable photographic root reports failure once, with no provider URL',()=>{
 const tiles=new TilesRenderer(),errors=[]
 const surface=new PhotoSurface(tiles,{unavailable:(...args)=>errors.push(args)})
 tiles.dispatchEvent({type:'load-error',tile:null,url:'https://example.invalid/private'})
 tiles.dispatchEvent({type:'load-error',tile:null,url:'https://example.invalid/private'})
 assert.deepEqual(errors,[[]])
 surface.dispose()
})

test('a 20-pixel silhouette across the river still refines after a low-altitude turn settles',()=>{
 const {tiles,surface,options}=setup()
 surface.update({...options,quality:{error:5.75,density:.00034,falloff:74}})
 const allowance=tiles.errorFalloff*(1-Math.exp(-((6000*tiles.errorFalloffDensity)**2)))
 assert.ok(20-allowance>tiles.errorTarget)
 assert.ok(allowance>4)
 surface.dispose()
})
