import {logoShader} from './exterior-lights.js'
import {skinShader} from './skin.js'
import {noseFragment} from './triple.js'
import {lowerBodyFragment} from './belly-finish.js'
import {cfmShader} from './cfm.js'
import {pwShader} from './pw1500g.js'
import {filmFragment} from './wrap.js'
import {houseFragment} from './house-paint.js'
import {doorKit,panelShader} from './panels.js'
import {operatorPrint} from './lettering.js'
import * as T from 'three'

// A scalar, periodic spray-paint grain. All colors and decals still come
// from the actual paint kit. Positions in metres keep the grain fixed to
// the moving aircraft, independent of UV resolution and camera distance.
let grain,grainReady
export function finishReady(){return grainReady}
function enamel(){
 if(grain)return grain
 // This texture is first requested by onBeforeCompile. A stationary view
 // may get no second draw when it arrives. Keep the existing error fallback.
 grainReady=new Promise(done=>{
  grain=new T.TextureLoader().load('/materials/enamel.png',done,undefined,done)
 })
 grain.wrapS=grain.wrapT=T.RepeatWrapping
 grain.colorSpace=T.NoColorSpace;grain.anisotropy=4
 return grain
}
export const finishStrength={value:1}
export function aircraftFinish(materials){
 for(const m of materials){
  cfmShader(m)
  pwShader(m)
  const p=m.userData
  const paint=!!(p.house||p.film||p.paint||p.painted||p.cowl||p.pigment)&&!p.fanPart&&!p.glaze&&!p.cabin&&!p.decal
  if(!m.isMeshStandardMaterial||(!p.inlet&&!paint&&!p.logoLamp))continue
  const previous=m.onBeforeCompile,key=m.customProgramCacheKey()
  m.customProgramCacheKey=()=>key+'-3dair-coat-5-'+Number(!!p.logoLamp)+Number(!!p.skin320)+Number(!!p.inlet)+Number(paint)+Number(!!p.panels)+Number(!!p.film)+Number(!!p.house)+Number(!!p.renew)+(p.underside?.key||'')
  m.onBeforeCompile=function(shader,renderer){
   previous.call(this,shader,renderer)
   let vertex='',varyings='',begin='',finish='',roughness='',normals='',metalness=''
   if(p.film){
    shader.uniforms.airPaint=p.film.art
    shader.uniforms.airPaintOn=p.film.on
    shader.fragmentShader='uniform sampler2D airPaint; uniform float airPaintOn;\n'+shader.fragmentShader
    vertex+='attribute vec4 airSkin;\n'
    varyings+='varying vec4 vAirSkin;\n'
    begin+='vAirSkin=airSkin;\n'
    finish+=filmFragment
   }
   if(p.renew){
    Object.assign(shader.uniforms,{noseOffset:p.renew.origin,noseScale:p.renew.scale,noseColor:p.renew.coat,noseNeutral:p.renew.neutral})
    vertex+='uniform vec3 noseOffset;uniform vec3 noseScale;\n'
    varyings+='varying vec3 bodyPoint;\n'
    begin+='bodyPoint=position*noseScale+noseOffset;\n'
    shader.fragmentShader='uniform vec3 noseColor;uniform float noseNeutral;\n'+shader.fragmentShader
    finish+=noseFragment
   }
   if(p.underside){
    shader.uniforms.paintGrid={value:new T.Vector4(...p.underside.origin)}
    vertex+='uniform vec4 paintGrid;\n'
    varyings+='varying vec3 lowerPoint;\n'
    begin+='lowerPoint=position*paintGrid.w+paintGrid.xyz;\n'
    finish+=lowerBodyFragment(p.underside.key)
   }
   if(p.logoLamp){
    shader.uniforms.logoLamp=p.logoLamp
    varyings+='uniform vec4 logoLamp; varying vec2 tailCoord;\n'
    begin+='tailCoord=position.yz*logoLamp.z+logoLamp.xy;\n'
    shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n'+logoShader)
   }
   if(p.skin320)finish+=skinShader
   if(p.panels){
    shader.uniforms.panelKit={value:doorKit()};shader.uniforms.hasPanels=p.panels
    shader.fragmentShader='uniform sampler2D panelKit; uniform float hasPanels;\n'+shader.fragmentShader
    finish+=panelShader
   }
   if(p.house){
    Object.assign(shader.uniforms,{houseInk:p.house.art,houseOn:p.house.on,houseFin:p.house.fin,houseTitle:p.house.title,houseCabin:p.house.cabin})
    vertex+='attribute vec3 houseCoord;\n'
    varyings+='varying vec3 vHouseCoord;\n'
    begin+='vHouseCoord=houseCoord;\n'
    shader.fragmentShader='uniform sampler2D houseInk; uniform float houseOn; uniform vec4 houseFin,houseTitle,houseCabin;\n'+shader.fragmentShader
    finish+=houseFragment
   }
   if(p.inlet){
    vertex+='attribute vec3 inletInfo;\n'
    varyings+='varying vec3 vInlet;\n'
    begin+='vInlet=inletInfo;\n'
    finish+=`
     float ring=smoothstep(.39,.92,vInlet.x);
     float liner=smoothstep(.27,.93,vInlet.y)*(1.-.91*ring);
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.54,.56,.58),ring);
     diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.172,.201,.237),vec3(.022,.031,.05),vInlet.z),liner);
    `
    roughness+='roughnessFactor=mix(roughnessFactor,.24,ring); roughnessFactor=mix(roughnessFactor,.55,liner);\n'
    metalness+='metalnessFactor=mix(metalnessFactor,.79,ring); metalnessFactor=mix(metalnessFactor,.36,liner);\n'
   }
   if(paint){
    shader.uniforms.enamelGrain={value:enamel()}
    shader.uniforms.enamelAmount=finishStrength
    varyings+='varying vec3 vCoatPosition; varying vec3 vCoatBlend;\n'
    begin+=`
     vec3 dimensions=vec3(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz),length(modelMatrix[2].xyz));
     vCoatPosition=position*dimensions;
     vCoatBlend=abs(normal);
    `
    finish+=`
     vec3 tri=pow(vCoatBlend,vec3(5.));
     tri=tri/max(.0001,dot(tri,vec3(1.)));
     vec3 p=vCoatPosition/.235;
     float grain=dot(tri,vec3(texture2D(enamelGrain,p.zy).r,texture2D(enamelGrain,p.xz).r,texture2D(enamelGrain,p.xy).r))-.5;
     float coating=enamelAmount${p.inlet?'*(1.-max(ring,liner))':''};
    `
    roughness+='roughnessFactor=clamp(roughnessFactor+.14*grain*coating,.085,1.);\n'
    if(p.skin320)roughness+='roughnessFactor+=skinRough;\n'
    normals+=`
     vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
     vec3 gradX=cross(dy,normal),gradY=cross(normal,dx);
     float det=dot(dx,gradX);
     vec3 bump=(gradX*dFdx(grain)+gradY*dFdy(grain))*.000063*coating;
     ${p.skin320?'bump+=gradX*dFdx(skinRelief)+gradY*dFdy(skinRelief);':''}
     normal=normalize(normal-sign(det)*bump/max(abs(det),1.e-12));
    `
    shader.fragmentShader='uniform sampler2D enamelGrain; uniform float enamelAmount;\n'+shader.fragmentShader
   }
   shader.vertexShader=vertex+varyings+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n'+begin)
   shader.fragmentShader=varyings+shader.fragmentShader
    .replace('#include <color_fragment>','#include <color_fragment>\n'+finish)
    .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n'+roughness)
    .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\n'+metalness)
    .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+normals)
  }
  operatorPrint(m)
 }
}
