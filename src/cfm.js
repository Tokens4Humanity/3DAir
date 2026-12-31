import * as T from 'three'

// The nacelle atlas is referenced in metres from the forward inlet edge.
// Print the two sides independently. These illustrative service stencils
// are general markings, and contain no operator or registration details.
let atlas
function maintenance(){
 if(atlas)return atlas
 const c=document.createElement('canvas')
 c.width=2048;c.height=1024
 const g=c.getContext('2d')
 for(let hand of [-1,1]){
  const dir=-hand
  const X=d=>1024+dir*(d-1.42)*1490
  g.save();g.translate(0,hand===-1?256:768)
  function label(msg,x,y,size,color){
   g.font='bold '+size+'px Arial';g.fillStyle=color;g.textAlign='center'
   g.lineWidth=size*.12;g.strokeStyle='#2e3444';g.strokeText(msg,x,y)
   g.fillText(msg,x,y)
  }
  const ivory='#e7e9e9',red='#bc1820',slate='#343845'
  function ring(x,y,r,width,col){
   g.lineWidth=width;g.strokeStyle=col;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.stroke()
  }
  const x=X(1.47)
  g.fillStyle=ivory;g.beginPath();g.arc(x,18,68,0,Math.PI*2);g.fill()
  ring(x,18,57,9,red)
  g.fillStyle=slate;g.beginPath();g.arc(x,2,8,0,Math.PI*2);g.fill()
  g.lineCap='round';g.lineJoin='round'
  function line(color,w,...coords){
   g.strokeStyle=color;g.lineWidth=w;g.beginPath();g.moveTo(...coords[0])
   for(const p of coords.slice(1))g.lineTo(...p)
   g.stroke()
  }
  line(slate,10,[x,17],[x,34])
  line(slate,6,[x-16,26],[x-11,13],[x+10,13],[x+16,27])
  line(slate,7,[x-12,54],[x,34],[x+11,54])
  line(red,10,[x-39,-19],[x+39,56])
  const p=X(1.693)
  g.save();g.translate(p,18)
  g.beginPath();g.moveTo(-dir*98,0);g.lineTo(dir*83,-71);g.lineTo(dir*83,71);g.closePath()
  g.lineWidth=8;g.strokeStyle=ivory;g.stroke();g.fillStyle=red;g.fill()
  label('DANGER',dir*29,-3,19,ivory)
  label('INTAKE',dir*29,18,18,ivory)
  g.restore()
  const u=X(1.127)
  label('CAUTION',u,-24,18,ivory)
  label('STAND CLEAR OF INLET',u,-1,18,ivory)
  label('WHEN ENGINE IS RUNNING',u,20,18,ivory)
  line(ivory,2,[u-135,31],[u+135,31])
  const r=X(1.558)
  line(ivory,23,[r-21*dir,128],[r+31*dir,-74])
  line(red,18,[r-21*dir,128],[r+31*dir,-74])
  label('LIFT',X(1.326),-162,13,ivory)
  label('LIFT',X(1.64),-162,13,ivory)
  g.restore()
 }
 atlas=new T.CanvasTexture(c);atlas.flipY=false;atlas.anisotropy=12;atlas.colorSpace=T.SRGBColorSpace
 return atlas
}

const perforations=`
 float theta=atan(vCase.y,vCase.x);
 vec2 p=vec2(theta*.862,vCase.z);
 float pixel=max(length(dFdx(vCase)),length(dFdy(vCase)));
 vec2 honey=p/.00395;
 honey.x+=mod(floor(honey.y),2.)*.5;
 float grille=length(fract(honey)-.5);
 float shadowDot=mix(1.-smoothstep(.19,.28,grille),.172,smoothstep(.0012,.0038,pixel));
 float cut=abs(fract(theta*1.9098593+.5)-.5)*.454;
 float joint=smoothstep(.003,.005+min(pixel,.01),cut);
 vec3 liner=mix(vec3(.067,.069,.073),diffuseColor.rgb,smoothstep(.28,.65,vCase.z));
 float mask=mix(1.,.51,shadowDot)*mix(.41,1.,joint);
 diffuseColor.rgb=liner*mask*(1.-.39*smoothstep(.32,.82,vCase.z));`

const inlet=`
 float theta=atan(vCase.y+.044,vCase.x);
 float alpha=vCase.z+.079*sin(theta);
 float outer=smoothstep(.90,.945,length(vCase.xy+vec2(0.,.04)));
 float px=max(length(dFdx(vCase)),length(dFdy(vCase)));
 float line=abs(fract(theta*.95492966+.5)-.5)*1.04;
 float rings=min(abs(alpha-.208),abs(alpha-.186));
 float group=abs(fract(theta*10./6.283185307+.5)-.5)*.627;
 vec2 hole=vec2(abs(fract(theta*156./6.283185307+.5)-.5)*.0396,rings);
 float fast=1.-smoothstep(.0022,.0035+min(.003,px),length(hole));
 float seam=1.-smoothstep(.0005,.0017+min(.001,px),line);
 vec2 row=abs(fract(vec2(theta*220./6.283185307,alpha/.033)+.5)-.5)*vec2(.028,.033);
 float joint=(1.-smoothstep(.002,.003+min(.0025,px),length(row)))*step(group,.038)*step(.0085,group)*step(.071,alpha);
 float fade=1.-smoothstep(.004,.023,px);
 diffuseColor.rgb*=1.-outer*fade*clamp(.65*fast+.83*seam+.67*joint,0.,.93);`
const stencils=`
 float side=sign(vCase.x);
 float y=vCase.y+.123;
 vec2 uv=vec2(.5-side*(vCase.z-1.42)*.7275390625,.5+side*.25-(y+.369)*1.455078125);
 vec4 label=texture2D(airMaintenance,clamp(uv,vec2(.0001),vec2(.9999)));
 float block=step(abs(y+.369),.169)*step(abs(vCase.z-1.42),.685);
 diffuseColor.rgb=mix(diffuseColor.rgb,label.rgb,label.a*block);`

export function cfmShader(material){
 const kind=({'3DA.Acoustic liner':'liner','3DA.Polished inlet':'metal','3DA.Fan cowl':'shell'})[material.name]
 if(!kind)return
 const prev=material.onBeforeCompile,key=material.customProgramCacheKey()
 material.customProgramCacheKey=()=>key+'-3dair-fan-'+kind
 material.onBeforeCompile=function(shader,renderer){
  prev.call(this,shader,renderer)
  const varying='varying vec3 vCase;\n'
  const label=kind==='shell'
  if(label)shader.uniforms.airMaintenance={value:maintenance()}
  shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vCase=position;')
  const texture=label?stencils:kind==='liner'?perforations:inlet
  shader.fragmentShader=varying+(label?'uniform sampler2D airMaintenance;\n':'')+shader.fragmentShader
    .replace('#include <alphamap_fragment>','#include <alphamap_fragment>\n{'+texture+'\n}')
 }
}
