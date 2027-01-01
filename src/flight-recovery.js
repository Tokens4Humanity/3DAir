// A flight can span several GPU contexts. Only the most recent loss may
// resume its clock or send it back to the map.
export class FlightRecovery{
 constructor({current,interrupted}){
  this.current=current
  this.interrupted=interrupted
 }
 cancel(){
  clearTimeout(this.pending?.timer)
  this.pending=null
 }
 lose(){
  this.cancel()
  const flight=this.current()
  if(!flight)return
  if(!flight.flying)return this.interrupted()
  flight.framesAt=null
  const job=this.pending={flight}
  job.timer=setTimeout(()=>this.fail(job),15000)
 }
 fail(job){
  if(this.pending!==job)return
  this.cancel()
  if(this.current()===job.flight)this.interrupted()
 }
 async restore(prepare){
  const job=this.pending
  if(!job)return
  try{
   if(!await prepare())return this.fail(job)
  }catch{return this.fail(job)}
  if(this.pending!==job)return
  this.cancel()
  const {flight}=job
  if(this.current()!==flight)return
  // Shader preparation can succeed before the first render target is rebuilt.
  flight.firstRestoredFrame=true
  flight.cameraTime=performance.now()
  if(flight.replay)flight.start=flight.cameraTime-flight.ms
  return true
 }
}
