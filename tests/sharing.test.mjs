import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import sharp from 'sharp'

const read=path=>readFileSync(path,'utf8')
const head=path=>read(path).split('</head>')[0]
const site='https://3dair.org'
const pages={'/':'index.html','/fleet':'fleet.html','/requests':'requests.html','/evaluation':'evaluation.html','/license':'aircraft-credits.html'}

test('static homepage previews are complete before the tracker starts',async()=>{
 const html=head('index.html')
 const tags=new Map()
 for(const [,key,value] of html.matchAll(/<meta (?:name|property)="([^"]+)" content="([^"]*)"/g)){
  assert.ok(!tags.has(key),'Repeated tag '+key)
  tags.set(key,value)
 }
 assert.equal(tags.get('og:type'),'website')
 assert.equal(tags.get('og:url'),site+'/')
 assert.equal(tags.get('og:site_name'),'3DAir')
 assert.equal(tags.get('twitter:card'),'summary_large_image')
 assert.equal(tags.get('og:image:type'),'image/jpeg')
 assert.equal(tags.get('og:image:width'),'1200')
 assert.equal(tags.get('og:image:height'),'630')
 assert.ok(tags.get('description')?.length)
 for(const [key,height] of [['og',630],['twitter',600]]){
  assert.equal(tags.get(key+':title'),html.match(/<title>(.+?)<\/title>/)[1])
  assert.equal(tags.get(key+':description'),tags.get('description'))
  assert.match(tags.get(key+':image:alt'),/Manhattan/)
  const image=new URL(tags.get(key+':image'))
  assert.equal(image.href,site+image.pathname)
  assert.ok(image.pathname.startsWith('/share/'))
  const file=readFileSync('public'+image.pathname)
  const info=await sharp(file).metadata()
  assert.deepEqual([info.format,info.width,info.height],['jpeg',1200,height])
  assert.ok(file.length<1_000_000,'Keep unfurls lightweight')
 }
})

test('robots advertises a sitemap of exactly the five canonical public pages',()=>{
 const robots=read('public/robots.txt')
 assert.ok(robots.split('\n').includes('Sitemap: '+site+'/sitemap.xml'))
 const xml=read('public/sitemap.xml')
 assert.ok(xml.includes('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'))
 const urls=[...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1])
 assert.deepEqual(urls.sort(),Object.keys(pages).map(path=>site+path).sort())
 for(const [path,file] of Object.entries(pages)){
  const links=[...head(file).matchAll(/<link rel="canonical" href="([^"]+)"/g)]
  assert.deepEqual(links.map(m=>m[1]),[site+path],file)
 }
})
