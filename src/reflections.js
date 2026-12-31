import * as T from 'three'
import {planEnvironment} from './aircraft-programs.js'

// Independent, low-frequency illumination for the aircraft's polished
// surfaces. Integrate over roughness in linear radiance. No ground imagery
// or pixels from the scenery renderer are read back or reprojected.
const shader=`
uniform vec3 toSun;
uniform vec4 air;
uniform vec3 cover;
varying vec3 direction;
float hash(vec2 p){
 vec3 v=fract(p.xyx*vec3(.1031,.103,.0973));
 v+=dot(v,v.yzx+33.33);
 return fract((v.x+v.y)*v.z);
}
float noise(vec2 p){
 vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);
 return mix(mix(hash(i),hash(i+vec2(1.,0.)),u.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),u.x),u.y);
}
float cloud(vec2 p){
 mat2 m=mat2(1.64,1.21,-1.21,1.64);
 float v=.48*noise(p);p=m*p+.27;
 v+=.26*noise(p);p=m*p+.85;
 v+=.14*noise(p);p=m*p-.35;
 v+=.08*noise(p);p=m*p-.16;
 v+=.04*noise(p);return v;
}
void main(){
 vec3 d=normalize(direction);
 float h=max(.0,air.x);
 float sun=max(0.,dot(toSun,d));
 float day=air.y,warm=air.z*day;
 float dip=sqrt(2.*h/6371.);
 float up=d.y+dip;
 float horizon=exp(-abs(up)*10.7);
 vec3 glow=mix(vec3(1.,.968,.899),vec3(1.,.48,.13),warm);
 vec3 edge=mix(vec3(.79,.872,.972),vec3(1.08,.61,.387),warm);
 vec3 high=mix(vec3(.13,.317,.65),vec3(.051,.172,.39),smoothstep(.0,11.,h));
 vec3 sky=mix(high,edge,exp(-max(.0,up)*2.8));
 sky+=glow*(.118*pow(sun,2.)+.61*pow(sun,23.)+2.6*pow(sun,226.))*air.w;
 vec2 p=d.xz/(abs(d.y)+.11);
 float f=cloud(p*3.1+vec2(22.7,-9.6));
 float layer=up>0.?cover.x:cover.y;
 float shade=smoothstep(.71-.55*layer,.97-.62*layer,f)*smoothstep(.0,.11,layer);
 vec3 overcast=mix(vec3(.28,.335,.404),vec3(.97,.989,1.03),f);
 sky=mix(sky,overcast,max(shade,.68*smoothstep(.75,1.,layer)));
 // Diffuse ground and cloud tops have different albedos. Distant
 // mountains and the horizon become brighter and cooler at cruise.
 vec3 land=mix(vec3(.095,.116,.11),vec3(.219,.234,.236),f);
 land=mix(land,vec3(.34,.453,.572),clamp(h*.035+.095*abs(p.x+p.y),.0,.95));
 land=mix(land,mix(vec3(.26,.308,.389),glow*.84,f),shade);
 vec3 c=mix(land,sky,smoothstep(-.052,.035,up));
 c=mix(c,edge+glow*.24*sun,horizon*.55);
 c*=mix(1.,.79,cover.z);
 vec3 moonlight=mix(vec3(.052,.073,.136),vec3(.213,.361,.71),smoothstep(-.21,.35,up));
 gl_FragColor=vec4(mix(moonlight,c,day),1.);
}`
export class SkyReflections{
 constructor(renderer){
  this.source=new T.Scene()
  this.renderer=renderer
  this.toSun=new T.Vector3()
  this.air=new T.Vector4()
  this.cover=new T.Vector3()
  const material=new T.ShaderMaterial({
   side:T.BackSide,depthTest:false,depthWrite:false,toneMapped:false,
   uniforms:{toSun:{value:this.toSun},air:{value:this.air},cover:{value:this.cover}},
   vertexShader:`varying vec3 direction;
   void main(){direction=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
   fragmentShader:shader
  })
  this.source.add(new T.Mesh(new T.BoxGeometry(2,2,2),material))
  this.updates=0
 }
 prepare(){
  const {filter,target}=planEnvironment(this.renderer,this.source)
  this.filter=filter
  return target
 }
 render(s){
  // The probe belongs to the world, not to the mouse or the camera.
  // Refresh only after a material change to the lighting or elevation.
  const key=[s.x,s.y,s.z,s.day,s.warm,s.strength,s.above,s.below,s.shade].map((n,i)=>Math.round(n*(i<3?48:18))).join(',')+','+Math.round(s.height*1.6)
  if(this.last===key)return null
  this.last=key
  this.toSun.set(s.x,s.z,-s.y)
  this.air.set(s.height,s.day,s.warm,s.strength)
  this.cover.set(s.above,s.below,s.shade)
  this.updates++
  this.filter??=new T.PMREMGenerator(this.renderer)
  return this.filter.fromScene(this.source,0,.1,4,{size:256})
 }
}
