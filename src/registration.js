import * as T from 'three'
import {markable} from './schemes.js'

// Side-projected registration kits. The local station, height, ink box and
// slope are tied to the exported surfaces. Reuse an atlas only on its own
// type, and keep metalwork, windows and moving blades clear of lettering.
export const stations={
 c180:[1.525,-.174,1.28,.222,.12,.37,0],
 c195:[1.684,.006,1.29,.201,.133,.445,1],
 aa1:[1.10,.033,1.09,.179,.013,.339,0],
 pa23:[2.11,-.591,1.42,.21,.057,.48,0],
 sira:[1.443,-.091,1.26,.224,.04,.37,0],
 p06t:[2.085,-.248,1.39,.25,.064,.408,0],
 twen:[2.012,-.166,1.46,.234,.056,.44,0],
 echo:[1.271,-.061,1.207,.185,.006,.387,0],
 be18:[2.246,-.175,1.59,.235,.102,.558,0],
 r22:[1.684,-1.13,1.03,.168,.061,.17,1],
 r44:[0.615,.092,.957,.165,.079,.169,1]
}
export function sideNumber(key,reg,materials){
 const spec=stations[key]
 if(!spec||!markable(reg))return null
 const outer=[...materials].find(m=>m.name==='AC.'+key+'.Exterior '+({pa23:'civil',p06t:'Full_White',r22:'paint1'}[key]||'texture'))
 if(!outer)return null
 const [z,y,w,h,tilt,depth,reverse]=spec
 const sheet=document.createElement('canvas')
 sheet.width=1024;sheet.height=192
 const ctx=sheet.getContext('2d')
 ctx.fillStyle=reverse?'#fffefa':'#1a2c46'
 ctx.strokeStyle=reverse?'#1a2739':'#fdfdff'
 ctx.lineWidth=7;ctx.lineJoin='round'
 ctx.font='bold 171px Arial';ctx.textAlign='center'
 ctx.strokeText(reg,512,156,963)
 ctx.fillText(reg,512,156,963)
 const ink=new T.CanvasTexture(sheet)
 ink.colorSpace=T.SRGBColorSpace;ink.flipY=false;ink.anisotropy=12
 const on={value:1}
 const prev=outer.onBeforeCompile,prior=outer.customProgramCacheKey()
 outer.customProgramCacheKey=()=>prior+'-side-registration'
 outer.onBeforeCompile=function(shader,renderer){
  prev.call(this,shader,renderer)
  shader.uniforms.numberLayout={value:new T.Vector4(z,y,w,h)}
  shader.uniforms.numberPlane={value:new T.Vector2(tilt,depth)}
  shader.uniforms.numberPrint={value:ink}
  shader.uniforms.showNumber=on
  const declarations='varying vec3 vLetter;\n'
  shader.vertexShader=declarations+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vLetter=position;')
  shader.fragmentShader=declarations+'uniform vec4 numberLayout;uniform vec2 numberPlane;uniform sampler2D numberPrint;uniform float showNumber;\n'+shader.fragmentShader
    .replace('#include <color_fragment>',`
     #include <color_fragment>
     {
      float delta=vLetter.z-numberLayout.x;
      vec2 uv=vec2(-sign(vLetter.x)*delta,numberLayout.y+numberPlane.x*delta-vLetter.y)/numberLayout.zw+.5;
      vec4 ink=texture2D(numberPrint,clamp(uv,vec2(.001),vec2(.999)));
      if(abs(vLetter.x)<numberPlane.y&&all(greaterThan(uv,vec2(0.)))&&all(lessThan(uv,vec2(1.))))
        diffuseColor.rgb=mix(diffuseColor.rgb,ink.rgb,showNumber*ink.a);
     }
    `)
 }
 return {on,dispose:()=>ink.dispose()}
}
