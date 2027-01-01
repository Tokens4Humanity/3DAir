// WRI and Meta CHMv2, CC BY 4.0. The public S3 objects do not grant
// browser cross-origin access. Read the indicated height block only.
// There is no user-provided host, file path, byte range or request header.
const root='https://dataforgood-fb-data.s3.us-east-1.amazonaws.com/forests/v2/global/dinov3_global_chm_v2_ml3/chm/'
const directoryBytes=98304
const indexes=new Map(),pending=new Map()

// Only the browser may reuse a successful block. A miss can be temporary.
export const canopyCacheControl=bytes=>bytes?'private, max-age=86400':'private, no-store'

export function canopyQuery(q){
 const xy=[q.get('x'),q.get('y')]
 return xy.every(v=>/^\d{1,5}$/.test(v)&&+v<16384)?xy.map(Number):null
}
function quadkey(x,y){
 let key=''
 for(let i=13;i>=4;i--)key+=((x>>i)&1)+2*((y>>i)&1)
 return key
}

// This dataset has a specific classic little-endian GeoTIFF layout.
// Locate the 8-bit 8192-square overview, skipping alpha masks. It has
// 16 x 16 Deflate blocks, aligned with the z14 Web Mercator cells.
export function canopyIndex(bytes){
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
 const short=i=>v.getUint16(i,true),long=i=>v.getUint32(i,true)
 if(long(0)!==0x002a4949)throw Error('Unexpected canopy format')
 let start=long(4)
 for(let level=0;start&&level<12;level++){
  const fields=new Map(),count=short(start)
  if(count>128)break
  for(let i=0;i<count;i++){
   const field=start+2+12*i
   const id=short(field),type=short(field+2),n=long(field+4)
   if(type===3&&n===1)fields.set(id,short(field+8))
   if(type===4&&(n===1||n===256&&(id===324||id===325)))fields.set(id,long(field+8))
  }
  start=long(start+2+count*12)
  if(fields.get(256)!==8192||fields.get(257)!==8192||fields.get(258)!==8)continue
  if(fields.get(259)!==8||fields.get(262)!==1||fields.get(277)!==1||
     fields.get(317)!==1||fields.get(322)!==512||fields.get(323)!==512||
     !fields.has(324)||!fields.has(325))break
  const blocks=new Uint32Array(512)
  for(let i=0;i<256;i++){
   const start=long(fields.get(324)+i*4),size=long(fields.get(325)+i*4)
   if(size>280000||size&&start<8192)throw Error('Invalid canopy block')
   blocks[i*2]=start;blocks[i*2+1]=size
  }
  return blocks
 }
 throw Error('Missing canopy overview')
}
async function range(read,url,start,size,caller){
 const end=start+size-1
 const timeout=AbortSignal.timeout(6000)
 const signal=caller?AbortSignal.any([timeout,caller]):timeout
 const response=await read(url,{headers:{range:'bytes='+start+'-'+end},redirect:'error',signal})
 if(response.status!==206){
  await response.body?.cancel()
  if(response.status===404||response.status===403)return null
  throw Error('Expected canopy range')
 }
 const length=response.headers.get('content-length')
 const received=response.headers.get('content-range')
 if(length&&+length>size||received&&!received.startsWith('bytes '+start+'-'+end+'/')){
  await response.body?.cancel()
  throw Error('Unexpected canopy range')
 }
 const data=new Uint8Array(await response.arrayBuffer())
 if(data.byteLength!==size)throw Error('Incomplete canopy range')
 return data
}
async function index(url,read,isolated,signal){
 const shared=read===fetch
 if(shared&&indexes.has(url))return indexes.get(url)
 // Workers must never borrow a pending request from a different context.
 const shareRequest=shared&&!isolated
 if(shareRequest&&pending.has(url))return pending.get(url)
 const request=range(read,url,0,directoryBytes,shareRequest?undefined:signal)
  .then(bytes=>bytes?canopyIndex(bytes):null)
 if(shareRequest)pending.set(url,request)
 try{
  const result=await request
  if(shared&&result){
   if(indexes.size>=32)indexes.delete(indexes.keys().next().value)
   indexes.set(url,result)
  }
  return result
 }finally{if(shareRequest)pending.delete(url)}
}
export async function canopyCell(x,y,{read=fetch,isolated=false,signal}={}){
 if(![x,y].every(v=>Number.isSafeInteger(v)&&v>=0&&v<16384))throw Error('Invalid canopy cell')
 const url=root+quadkey(x,y)+'.tif'
 signal?.throwIfAborted()
 const blocks=await index(url,read,isolated,signal)
 // A shared local directory may finish after this particular client left.
 signal?.throwIfAborted()
 const i=2*(y%16*16+x%16)
 if(!blocks?.[i+1])return null
 return range(read,url,blocks[i],blocks[i+1],signal)
}
