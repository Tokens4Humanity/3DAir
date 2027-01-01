import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {localScenery} from '../server/preview.mjs'
import site from '../cloudflare/site.mjs'
import {schema,statements} from '../cloudflare/database.mjs'
import {registry} from '../cloudflare/registry.mjs'
import {glbRelease} from '../cloudflare/prepare.mjs'

const origin='https://3dair.org'
const preview='eyJpreview.test.example'
const secrets={ADSB_LOL_KEY:'private-flight-test',CESIUM_ION_TOKEN:'official-view',CESIUM_PREVIEW_TOKEN:preview}
const visit=(env,path,init)=>site.fetch(new Request(origin+path,init),env)

test('phone map config uses the usual traffic cadence without delivering a 3D token',async()=>{
 for(const [env,refresh] of [[secrets,8000],[{},20000]]){
  const response=await visit(env,'/api/config?map=1')
  assert.deepEqual(await response.json(),{ion:'',refresh})
 }
})

test('a fresh clone resolves only the loopback preview once, even with concurrent requests',async t=>{
 let requests=0
 t.mock.method(globalThis,'fetch',async(url,init)=>{
  requests++
  assert.equal(url,origin+'/api/cesium-preview')
  assert.equal(init.credentials,'omit')
  assert.equal(init.redirect,'error')
  assert.equal(init.headers,undefined)
  return site.fetch(new Request(url,init),secrets)
 })
 const token=localScenery({CESIUM_ION_TOKEN:'  ',ADSB_LOL_KEY:'local-flights'})
 for(const host of ['localhost','localhost:5173','localhost:5183.example.org','127.0.0.1:80','3dair.org',undefined]){
  assert.equal(await token(host),'')
 }
 assert.equal(requests,0)
 const hosts=['localhost:5183','127.0.0.1:5183']
 assert.deepEqual(await Promise.all(hosts.map(token)),[preview,preview])
 assert.equal(await token(hosts[0]),preview)
 assert.equal(await token('example.com:5183'),'')
 assert.equal(requests,1)
})

test('personal token wins, opt-out works, failed previews do not affect anonymous traffic',async t=>{
 let calls=0
 t.mock.method(globalThis,'fetch',async()=>{calls++;return Response.json({ion:'invalid'})})
 const get=env=>localScenery(env)('localhost:5183')
 assert.equal(await get({CESIUM_ION_TOKEN:'  personal  '}),'personal')
 assert.equal(await get({CESIUM_PREVIEW:'off',CESIUM_ION_TOKEN:'mine'}),'mine')
 assert.equal(await get({CESIUM_PREVIEW:'off'}),'')
 assert.equal(await get({CESIUM_ION_TOKEN:'same',ADSB_LOL_KEY:'same'}),'')
 assert.equal(calls,0)
 const cold=localScenery({})
 assert.equal(await cold('localhost:5183'),'')
 assert.equal(await cold('localhost:5183'),'')
 assert.equal(calls,1)
 assert.deepEqual(await (await visit({},'/api/config')).json(),{ion:'',refresh:20000})
})

test('local preview rotates after five minutes and backs off briefly on service failure',async t=>{
 let now=1000,calls=0
 t.mock.method(Date,'now',()=>now)
 t.mock.method(globalThis,'fetch',async()=>{
  if(++calls===1)throw Error('offline')
  return Response.json({ion:preview+calls})
 })
 const get=localScenery({})
 assert.equal(await get('localhost:5183'),'')
 now+=14999
 assert.equal(await get('localhost:5183'),'')
 now+=1
 assert.equal(await get('localhost:5183'),preview+'2')
 now+=299999
 assert.equal(await get('localhost:5183'),preview+'2')
 now+=1
 assert.equal(await get('localhost:5183'),preview+'3')
})

test('production and preview bindings stay separate, including missing and misbound tokens',async()=>{
 for(const [path,expected] of [['/api/config',{ion:'official-view',refresh:8000}],['/api/cesium-preview',{ion:preview}]]){
  const res=await visit(secrets,path)
  assert.match(res.headers.get('cache-control'),/no-store/)
  assert.equal(res.headers.get('access-control-allow-origin'),null)
  assert.deepEqual(await res.json(),expected)
  assert.equal((await visit(secrets,path,{method:'POST'})).status,405)
  assert.equal((await visit(secrets,path,{headers:{origin:'https://example.org'}})).status,403)
 }
 for(const value of [undefined,' ',secrets.ADSB_LOL_KEY,secrets.CESIUM_ION_TOKEN]){
  const res=await visit({...secrets,CESIUM_PREVIEW_TOKEN:value},'/api/cesium-preview')
  assert.equal(res.status,503)
  assert.deepEqual(await res.json(),{error:'Preview unavailable'})
 }
})

test('the Worker refuses upstream redirects and honors provider cooldown without an identity switch',async t=>{
 let calls=0
 t.mock.method(globalThis,'fetch',async(url,init)=>{
  assert.equal(new URL(url).hostname,'api.adsb.lol')
  assert.equal(init.headers['x-api-key'],secrets.ADSB_LOL_KEY)
  assert.equal(init.redirect,'manual')
  if(!calls++)return Response.redirect('https://example.org/')
  return new Response('limit',{status:429,headers:{'retry-after':'90'}})
 })
 const env={...secrets}
 const fetchFeed=()=>visit(env,'/api/traffic?lat=40&lon=-74&r=24')
 const first=await fetchFeed()
 assert.equal(first.status,503)
 assert.deepEqual(await first.json(),{error:'Traffic source unavailable',retry:0})
 for(let i=0;i<2;i++){
  const res=await fetchFeed()
  assert.equal(res.status,429)
  assert.ok(+res.headers.get('retry-after')>0)
 }
 assert.equal(calls,2)
})

function database(t){
 const db=new DatabaseSync(':memory:')
 db.exec(schema)
 t.after(()=>db.close())
 let reads=0
 const create=(sql,args=[])=>({
  bind:(...values)=>create(sql,values),
  all:()=>{reads++;return {results:db.prepare(sql).all(...args)}},
  first:()=>db.prepare(sql).get(...args),
  run:()=>db.prepare(sql).run(...args)
 })
 return {db,env:{REQUESTS:{prepare:create}},reads:()=>reads}
}

test('the catalog accepts only aggregate fields and enforces the limit on streams without a length',async t=>{
 const {env}=database(t)
 const path='/api/model-requests'
 const post=(body,headers={})=>visit(env,path,{method:'POST',headers:{origin,'content-type':'application/json',...headers},body})
 const entry={kind:'paint',brand:'DAL',type:'E170',shown:'E170'}
 const valid=JSON.stringify(entry)
 for(let i=0;i<2;i++)assert.equal((await post(valid)).status,200)
 assert.equal((await post(valid,{origin:'https://example.net'})).status,403)
 assert.equal((await post(valid,{'content-type':'text/plain'})).status,415)
 assert.equal((await post(JSON.stringify({...entry,call:'TEST'}))).status,400)
 assert.equal((await post('bad json')).status,400)
 assert.equal((await post(' '.repeat(257))).status,413)
 const {entries}=await (await visit(env,path)).json()
 assert.equal(entries.length,1)
 assert.equal(entries[0].selections,2)
 assert.deepEqual(Object.keys(entries[0]).sort(),['brand','first','kind','last','selections','shown','type'])
})

test('technical equipment lookups require matching identifiers and keep the provider flight during outages',async t=>{
 const {db,env,reads}=database(t)
 const input={date:'2026-12-01',models:{a:['Airbus','A320-212']},fleet:{A4000F:['N357NW','a','eng',1991]},engines:{eng:'CFM'},delta:{A4000F:['123','CFM','Museum',7]}}
 for(const sql of statements('faa',input))db.exec(sql)
 for(const sql of statements('anac',{date:input.date,fleet:{'PS-LBR':['A21N','Airbus','A321-271NX',2026]}}))db.exec(sql)
 const get=async query=>(await (await visit(env,'/api/airframe?'+query)).json()).plane
 assert.equal((await get('q=A4000F&reg=N357NW&call=DAL988')).ship,'123')
 assert.equal((await get('q=A4000F&reg=N357NW&call=UAL988')).ship,undefined)
 assert.equal(await get('q=A4000F&reg=N357NE'),null)
 const us={id:'A4000F',reg:'N357NW',type:'A20N'}
 const br={id:'E4A526',reg:'PS-LBR',type:'A21N'}
 const list=[us,br,{...us,reg:'N123'},{...us,type:'C172'},{...br,type:'A321'},{...br,id:'~E4A526'}]
 const apply=registry(env.REQUESTS)
 const rows=await apply(list)
 assert.equal(rows[0].type,'A320')
 assert.equal(rows[0].reportedType,'A20N')
 assert.equal(rows[1].equipment.agency,'ANAC')
 assert.equal(rows[1].equipment.model,'A321-271NX')
 assert.deepEqual(rows.slice(2),list.slice(2))
 assert.deepEqual(await apply(list),rows)
 assert.equal(reads(),2)
 assert.deepEqual(await registry({prepare(){throw Error('offline')}})(list),list)
})

test('only versioned browser GLBs are fetched from R2 and stable URLs revalidate',async()=>{
 const manifest=JSON.parse(readFileSync('assets/web.lock.json','utf8'))
 const {release,files}=glbRelease(manifest)
 const production=JSON.parse(readFileSync('cloudflare/wrangler.jsonc','utf8')).env.production
 assert.equal(release,production.vars.AIRCRAFT_RELEASE)
 assert.ok(files.some(([name])=>name==='public/models/a320.glb'))
 const keys=[]
 const env={...production.vars,AIRCRAFT:{async get(key){
  keys.push(key)
  if(key.endsWith('/absent.glb'))return null
  return {body:'glTF',size:4,httpEtag:'"sample"'}
 }}}
 for(const path of ['/models/a320.blend','/models/private/example.glb','/fleet/fake.glb','/assets/incoming/x.glb','/.env','/api/unknown']){
  assert.equal((await visit(env,path)).status,404)
 }
 assert.equal(keys.length,0)
 const path='/models/a320.glb'
 const response=await visit(env,path)
 assert.equal(keys[0],release+path)
 assert.match(response.headers.get('cache-control'),/must-revalidate/)
 assert.equal(response.headers.get('content-type'),'model/gltf-binary')
 assert.equal(await response.text(),'glTF')
 assert.equal((await visit(env,path,{method:'HEAD'})).body,null)
 assert.equal((await visit(env,path,{headers:{'if-none-match':'"sample"'}})).status,304)
 assert.equal((await visit(env,'/mechanisms/gear/test.glb')).status,200)
 assert.equal((await visit(env,'/models/absent.glb')).status,404)
 for(const path of ['/api/roads?x=2048&y=3','/api/stations?lat=91&lon=2','/api/airframe?q=A4000F&reg=invalid']){
  assert.equal((await visit(env,path)).status,400)
 }
})
