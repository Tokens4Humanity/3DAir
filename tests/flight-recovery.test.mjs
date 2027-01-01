import {test} from 'node:test'
import assert from 'node:assert/strict'
import {FlightRecovery} from '../src/flight-recovery.js'

function scenario(t){
 t.mock.timers.enable({apis:['setTimeout']})
 let clock=100000
 t.mock.method(performance,'now',()=>clock)
 const state={flight:{flying:25,replay:true,ms:42000,start:58000,paused:false},warnings:0}
 const recovery=new FlightRecovery({
  current:()=>state.flight,
  interrupted:()=>{state.flight=null;state.warnings++}
 })
 const advance=ms=>{clock+=ms;t.mock.timers.tick(ms)}
 return {state,recovery,advance}
}

test('recovery freezes playback and preserves the prior play or pause choice',async t=>{
 const {state,recovery,advance}=scenario(t)
 for(const paused of [false,true]){
  const flight=state.flight
  flight.paused=paused
  recovery.lose()
  advance(3200)
  assert.ok(recovery.pending)
  assert.ok(await recovery.restore(async()=>true))
  assert.equal(state.flight,flight)
  assert.equal(flight.ms,42000)
  assert.equal(flight.paused,paused)
  assert.equal(performance.now()-flight.start,42000)
  assert.equal(flight.cameraTime,performance.now())
  assert.ok(!recovery.pending)
  advance(16000)
  assert.equal(state.warnings,0)
 }
})

test('an interrupted opening and a failed restore each return to the map once',async t=>{
 const {state,recovery,advance}=scenario(t)
 state.flight.flying=undefined
 recovery.lose()
 assert.equal(state.warnings,1)
 assert.ok(!recovery.pending)
 for(const prepare of [async()=>false,async()=>{throw Error('Failed to link')}]){
  state.flight={flying:42}
  recovery.lose()
  assert.ok(!await recovery.restore(prepare))
  assert.equal(state.flight,null)
 }
 advance(30000)
 assert.equal(state.warnings,3)
})

test('a second loss supersedes old work and gives its own restoration 15 seconds',async t=>{
 const {state,recovery,advance}=scenario(t)
 recovery.lose()
 const gate=Promise.withResolvers()
 const stale=recovery.restore(()=>gate.promise)
 advance(10000)
 recovery.lose()
 gate.reject(Error('Lost the first context'))
 assert.ok(!await stale)
 advance(14999)
 assert.equal(state.warnings,0)
 const late=Promise.withResolvers()
 const finishing=recovery.restore(()=>late.promise)
 advance(1)
 assert.equal(state.warnings,1)
 late.resolve(true)
 assert.ok(!await finishing)
 assert.equal(state.flight,null)
})

test('leaving during restoration cancels the deadline and cannot affect the next flight',async t=>{
 const {state,recovery,advance}=scenario(t)
 recovery.lose()
 const gate=Promise.withResolvers()
 const previous=recovery.restore(()=>gate.promise)
 recovery.cancel()
 const next=state.flight={flying:22,start:123}
 gate.resolve(true)
 assert.ok(!await previous)
 advance(30000)
 assert.equal(state.flight,next)
 assert.equal(next.start,123)
 assert.equal(state.warnings,0)
})

test('a lost context discards an unfinished marker and the prepared traffic passes',async()=>{
 const {OverheadAircraft}=await import('../src/overhead-aircraft.js')
 const {releaseGraphics}=await import('../src/earth/graphics.js')
 const root={querySelector:()=>({getContext:()=>({})}),classList:{remove(){}},style:{setProperty(){}}}
 const marker=new OverheadAircraft(root)
 const read=Promise.withResolvers()
 const renderer={getRenderTarget(){},setRenderTarget(){},shadowMap:{},render(){},readRenderTargetPixelsAsync:()=>read.promise}
 const aircraft={body:{},serial:7,span:25,scene:{traverse(){}},env:null,renderer,
  pivot:{rotation:{x:0,y:0,z:0}},sun:{color:{b:1}}}
 marker.update(aircraft,0)
 assert.ok(marker.pending)
 const resource={dispose(){}}
 const slot={target:resource,shown:true,prepared:2,plane:{preparing:{}}}
 const atmo={shadow:{target:resource,coat:resource},night:{lights:{},roads:{}},water:{},volume:{uniforms:{}}}
 // The aircraft owns its environment and has already disposed it.
 releaseGraphics({scene:resource,aircraft,atmo,nearby:{slots:[slot]},overview:{marker}})
 read.reject(Error('Readback belongs to the old context'))
 await new Promise(resolve=>setImmediate(resolve))
 assert.ok(!marker.failed&&!marker.pending)
 assert.notEqual(marker.serial,aircraft.serial)
 assert.ok(!slot.shown&&!slot.plane.preparing)
 assert.notEqual(slot.prepared,2)
 marker.destroy()
})
