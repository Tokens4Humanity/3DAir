// One store per kind of resource. The caller supplies visible tiles in
// priority order. Jobs have a unique controller even on a quick return.
export class TileStore{
 constructor({limit,load,onLoad,onUnload,maxEmpty=256}){
  this.load=load;this.limit=limit
  this.onLoad=onLoad;this.onUnload=onUnload
  this.resident=new Map()
  this.maxEmpty=maxEmpty
  this.empty=0
  this.active=new Map()
  this.failed=new Map()
  this.queue=[]
  this.bytes=0
  this.version=0
 }
 get(tile){return this.resident.get(tile)}
 get pending(){return this.active.size+this.queue.length}
 // All failures use the same cooldown on a monotonic clock. The oldest expires first.
 get retryAt(){return this.failed.values().next().value??Infinity}
 request(candidates,hold,now=performance.now()){
  const wanted=new Set(candidates)
  for(const [tile,job] of this.active)if(!wanted.has(tile))job.abort()
  for(const [tile,retry] of this.failed)if(now>=retry)this.failed.delete(tile)
  this.now=now
  this.queue=[]
  for(const tile of wanted){
   const item=this.get(tile)
   if(item){
    this.resident.delete(tile)
    this.resident.set(tile,item)
   }else if(!hold&&!this.active.has(tile)&&!this.failed.has(tile))this.queue.push(tile)
  }
  this.pump()
 }
 pump(){
  while(this.active.size<this.limit&&this.queue.length){
   const tile=this.queue.shift(),job=new AbortController()
   this.active.set(tile,job)
   this.start(tile,job)
  }
 }
 async start(tile,job){
  try{
   const item=await this.load(tile,job.signal)
   if(job.signal.aborted){item.dispose();return}
   this.resident.set(tile,item)
   if(!item.bytes)this.empty++
   this.bytes+=item.bytes
   this.version++
   this.onLoad?.(tile,item)
  }catch{
   if(!job.signal.aborted){
    this.failed.set(tile,this.now+15000)
    this.version++
   }
  }finally{
   if(this.active.get(tile)===job)this.active.delete(tile)
   this.pump()
  }
 }
 trim(budget,visible){
  for(const [tile,item] of this.resident){
   // Water and rural tiles can have no geometry. Bound their records
   // independently so a long ocean crossing cannot grow the index forever.
   if(this.bytes<=budget&&this.empty<=this.maxEmpty)break
   if(this.bytes<=budget&&item.bytes)continue
   if(visible.has(tile))continue
   this.resident.delete(tile)
   if(!item.bytes)this.empty--
   this.bytes-=item.bytes
   this.onUnload?.(tile,item)
   item.dispose()
   this.version++
  }
 }
 clear(){
  this.request([],true)
  this.active.clear()
  this.failed.clear()
  this.trim(-1,new Set())
 }
}
