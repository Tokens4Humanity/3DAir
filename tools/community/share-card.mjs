// Run from the repository root with Playwright Chromium installed.
// This is an offline web layout using the same map capture as the README.
import {mkdirSync,readFileSync} from 'node:fs'
import {chromium} from 'playwright'

const uri=(file,type)=>'data:'+type+';base64,'+readFileSync(file).toString('base64')
const flight=uri('docs/delta-new-york.jpg','image/jpeg')
const mark=uri('public/mark.svg','image/svg+xml')
const inter=uri('public/vendor/inter.woff2','font/woff2')
const browser=await chromium.launch()
try{
 const page=await browser.newPage({offline:true,viewport:{width:1200,height:630}})
 await page.setContent(`<!doctype html><html lang="en"><meta charset="utf-8">
  <style>
   @font-face{font-family:Inter;src:url(${inter}) format('woff2');font-weight:100 900}
   body{margin:0;overflow:hidden}
   .view{position:absolute;inset:0;height:100%;width:100%;object-fit:cover;object-position:left bottom}
   .brand{position:absolute;display:flex;align-items:center;gap:8px;top:33px;left:40px;
          color:#142031;font:780 64px/1 Inter;letter-spacing:-.05em}
   .brand img{width:72px}
  </style>
  <img class="view" src="${flight}" alt="Delta Connection over Manhattan">
  <div class="brand"><img src="${mark}" alt="">3DAir</div></html>`)
 await page.evaluate(async()=>{
  await document.fonts.ready
  await Promise.all([...document.images].map(img=>img.decode()))
 })
 mkdirSync('public/share',{recursive:true})
 for(const [suffix,height] of [['',630],['-x',600]]){
  await page.setViewportSize({width:1200,height})
  await page.screenshot({path:'public/share/delta-manhattan'+suffix+'.jpg',quality:92})
 }
}finally{
 await browser.close()
}
