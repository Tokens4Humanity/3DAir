import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Vector3,PerspectiveCamera} from 'three'
import {ecef,localFrame,project,unproject,viewInSpace} from '../src/earth/geodesy.js'
import {elevation,terrarium,meshGrid,renderedHeight,patchGrid} from '../src/earth/topography.js'

const near=(a,b,epsilon=1e-6)=>assert.ok(Math.abs(a-b)<epsilon,a+' vs '+b)
test('WGS84 axes and the local aircraft basis agree in metres',()=>{
 near(ecef(0,0).x,6378137)
 near(ecef(0,90).y,6378137)
 near(ecef(90,0).z,6356752.314245,.0001)
 const frame=localFrame({lat:0,lon:0},44)
 const local=new Vector3(6378191,37,9).applyMatrix4(frame.toLocal)
 assert.deepEqual(local.toArray(),[37,10,-9])
})
test('the aircraft moves one millimetre vertically without rounding Earth to a float',()=>{
 for(const [lat,lon] of [[40.7,-74.1],[-33,151],[83,-122],[0,180]]){
  const frame=localFrame({lat,lon},11000)
  const v=ecef(lat,lon,11000.001).applyMatrix4(frame.toLocal)
  near(v.length(),.001,1e-8)
  near(v.y,.001,1e-8)
  const eye=new Vector3(8,2,-15)
  const camera=new PerspectiveCamera(33,16/9,.5,1e5)
  camera.position.copy(eye)
  camera.lookAt(0,0,0)
  const view=viewInSpace(camera,frame)
  near(view.eye.distanceTo(frame.center),17.11724277)
  near(view.direction.dot(frame.center.clone().sub(view.eye).normalize()),1)
 }
})
test('XYZ projection wraps the date line and keeps the north and south limits finite',()=>{
 assert.deepEqual(project(0,0,4),{x:8,y:8,z:4})
 near(project(0,180,11).x,0)
 near(project(90,0,11).y,0)
 assert.ok(project(-90,0,11).y<2048)
 const {lat,lon}=unproject(project(40.71,-74.01,16))
 near(lat,40.71)
 near(lon,-74.01)
 const frame=localFrame({lat:0,lon:179.999999},0)
 near(ecef(0,-179.999999).applyMatrix4(frame.toLocal).x,.22263898,.000001)
})

test('Terrarium interpolation crosses byte carries, the equator and parent boundaries',()=>{
 near(terrarium(127,255,128),-.5)
 near(terrarium(131,232,64),1000.25)
 const a=Uint8Array.from([127,255,0,255,128,1,0,255,128,3,0,255,128,5,0,255])
 const raster={x:0,y:0,z:0,width:2,data:a}
 near(elevation(raster,.5,.5),2)
 near(elevation(raster,0,0),-1)
 near(elevation(raster,1,1),5)
 near(elevation(raster,.75,.25),1)
})
test('tiles use outward triangles, shared edge coordinates, a geoid offset and skirts',()=>{
 const n=8,point=(grid,i)=>new Vector3().fromArray(grid.positions,3*i).add(grid.center)
 const grid=x=>meshGrid({x,y:8192,z:14},n,(u,v)=>20+v*10,()=>-34)
 const a=grid(8191),b=grid(8192)
 near(point(b,0).x,6378137-14,.001)
 for(let j=0;j<=n;j++)near(point(a,j*(n+1)+n).distanceTo(point(b,j*(n+1))),0,.001)
 const [p,q,r]=Array.from(b.indices.slice(0,3),i=>point(b,i))
 assert.ok(q.sub(p).cross(r.sub(p)).dot(p)>0)
 assert.ok(b.indices.length>6*n*n)
 assert.ok(Math.max(...b.indices)<b.positions.length/3)
 assert.ok(point(b,(n+1)**2).length()<p.length()-5)
 assert.deepEqual(Array.from(b.uv.slice(0,2)),[0,0])
})

test('wheel contact follows either rendered triangle, without interpolating the skirt',()=>{
 const grid=meshGrid({x:32768,y:32768,z:16},1,(u,v)=>u*v*100,()=>-25)
 near(renderedHeight(grid,.35,.45),-25)
 near(renderedHeight(grid,.75,.8),30)
 near(renderedHeight(grid,1,1),75)
 assert.equal(renderedHeight(grid,-.01,1),undefined)
})

test('a temporary patch uses the parent height field and the exact partial image coordinates',()=>{
 const base={x:500,y:702,z:10},slot={x:2003,y:2809,z:12}
 const terrain=meshGrid(base,32,(u,v)=>100*u+420*v,()=>-26)
 const patch=patchGrid(base,slot,terrain)
 const expected=meshGrid(slot,8,(u,v)=>25*(u+3)+105*(v+1),()=>-26)
 for(const i of [0,6,8,80,72]){
  near(patch.heights[i],expected.heights[i])
  near(patch.uv[i*2],.75+.25*expected.uv[i*2])
  near(patch.uv[i*2+1],.25+.25*expected.uv[i*2+1])
 }
 assert.deepEqual(patch.center,expected.center)
 assert.ok(patch.indices.length>8*8*6)
})

// The two components describe the upward normal in local geographic
// coordinates. North is opposite the direction of increasing tile row.
test('survey slope faces downhill in metres at the equator and high latitudes',()=>{
 for(const t of [{x:8192,y:8192,z:14},{x:1280,y:2800,z:14}]){
  const lat=unproject({x:t.x+.5,y:t.y+.5,z:t.z}).lat
  const width=2*Math.PI*6378137*Math.cos(lat*Math.PI/180)/2**t.z
  const ramp=meshGrid(t,8,(u,v)=>width*(.5*u+.25*v),()=>-22)
  const normal=new Vector3(-.5,.25,1).normalize()
  assert.equal(ramp.slope.byteLength,2*ramp.positions.length/3)
  for(let i=0;i<ramp.positions.length/3;i++){
   near(ramp.slope[2*i]/127,normal.x,.005)
   near(ramp.slope[2*i+1]/127,normal.y,.005)
  }
  const flat=meshGrid(t,8,()=>788,()=>22)
  assert.ok(flat.slope.every(x=>x===0))
 }
})

test('a missing child lit from a parent keeps the slope on either side of an edge',()=>{
 const t={x:1892,y:3236,z:13}
 const original=meshGrid(t,32,(u,v)=>335*u-660*v,()=>-31)
 const part=patchGrid(t,{x:3785,y:6473,z:14},original)
 assert.ok(part.slope instanceof Int8Array)
 for(let i=0;i<part.slope.length;i++)assert.ok(Math.abs(part.slope[i]-original.slope[i%2])<=1)
})
