// One worker owns decoding, geometry and recent elevation samples.
// Jobs are identified independently of the flight and of any provider URL.
export class EarthService{
 constructor(create=()=>new Worker(new URL('./earth-worker.js',import.meta.url),{type:'module'})){
  this.create=create
  this.next=0
  this.pending=new Map()
  this.received=0
 }
 start(){
  const worker=this.worker=this.create()
  worker.onmessage=({data:{id,result,bytes,error}})=>{
   if(bytes){this.received+=bytes;return}
   const job=this.pending.get(id)
   if(!job){result?.image?.close();return}
   if(error)job.reject(Error('Earth data unavailable'))
   else job.resolve(result)
  }
  worker.onerror=()=>this.dispose()
 }
 request(kind,tile,signal){
  if(!this.worker)this.start()
  const id=++this.next
  return new Promise((resolve,reject)=>{
   signal?.throwIfAborted()
   const cancel=()=>{
    this.worker?.postMessage({cancel:id})
    this.pending.delete(id)
    reject(new DOMException('Canceled','AbortError'))
   }
   this.pending.set(id,{resolve,reject})
   signal?.addEventListener('abort',cancel,{once:true})
   this.pending.get(id).finish=()=>signal?.removeEventListener('abort',cancel)
   this.worker.postMessage({id,kind,tile})
  }).finally(()=>{
   this.pending.get(id)?.finish()
   this.pending.delete(id)
  })
 }
 sample(points,signal){return this.request('sample',points,signal)}
 dispose(){
  this.worker?.terminate();this.worker=null
  for(const job of this.pending.values())job.reject(Error('Surface closed'))
 }
}
