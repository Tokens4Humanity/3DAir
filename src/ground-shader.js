// The inset and the flight camera share the same sun and night lights.
// Both supply their own eye, relative surface point and pixel angle in radians.
export const groundShader=`
// The broad glow follows a historical VIIRS composite. Finer lights are
// illustrative, attached to the earth and attenuated at oblique angles.
uniform sampler2D nightField;
uniform sampler2D streetField;
uniform vec3 streetCenter;
uniform vec3 nightCenter;
float sparks(vec2 uv,float footprint,float density,out float tint){
 vec2 cell=floor(uv);
 float a=hash(cell);
 tint=hash(cell+vec2(17.,8.));
 vec2 delta=fract(uv)-.5-(vec2(tint,hash(cell+13.8))-.5)*.8;
 float r2=dot(delta,delta);
 float width=.00043+min(.073,.25*footprint*footprint);
 float core=exp(-r2/width)*.00043/width;
 float halo=.136*exp(-r2/(width+.005))*.005/(width+.005);
 float pinned=(core+halo)*smoothstep(.0,.11,density-a)*(.51+1.94*tint*tint);
 return mix(pinned,.0038*density,smoothstep(.22,.62,footprint));
}
vec3 nightEmission(vec3 eye,vec3 relative,float distanceKm,float optical,float z,float pixelAngle){
 vec3 p=eye+relative;
 vec3 normal=cross(dFdx(relative),dFdy(relative));
 float flatLand=smoothstep(.55,.95,abs(dot(normal,normalize(p)))/max(1.e-12,length(normal)));
 vec2 ll=degrees(vec2(atan(p.y,p.x),atan(p.z*1.006739497,length(p.xy))));
 vec2 off=ll-nightCenter.xy;
 off.x=mod(off.x+180.,360.)-180.;
 vec2 st=.5+vec2(off.x,-off.y)/15.;
 float edge=1.-smoothstep(5.85,7.45,max(abs(off.x),abs(off.y)));
 if(edge<.001)return vec3(0.);
 // R is the measured greyscale image, G the independent land fraction.
 vec2 land=textureLod(nightField,st,0.).rg;
 float wide=textureLod(nightField,st,3.8).r;
 float town=textureLod(nightField,st,1.8).r;
 float coast=smoothstep(.37,.73,land.g);
 vec3 sodium=vec3(1.,.616,.305);
 vec3 glow=sodium*(.032*wide+.034*town);
 float level=pow(max(0.,land.r-.011),.81);
 if(level>.003&&coast>.005){
  vec2 ground=ll*vec2(82.,111.2);
  float footprint=distanceKm*pixelAngle/max(abs(z),.14);
  float local=smoothstep(.1,2.1,distanceKm);
  float v=hash(floor(ground*1.7)),h=hash(floor(ground*4.85));
  float tintA,tintB;
  float large=sparks(ground*5.2,footprint*5.2,level*.61+.35,tintA);
  vec2 rotated=mat2(.8,.6,-.6,.8)*ground;
  float small=sparks(rotated*13.9,footprint*13.9,level*.8+.17,tintB);
  vec3 cool=vec3(.86,.917,1.);
  vec3 district=mix(sodium,cool,.46*smoothstep(.56,.94,v));
  vec3 points=mix(district,cool,smoothstep(.81,.985,tintA))*(large*.48)
   +mix(district,cool,smoothstep(.77,1.,tintB))*(small*1.13);
  vec3 roads=vec3(0.);
  if(streetCenter.z>0.&&abs(ll.y)<85.){
   vec2 mercator=vec2(ll.x/360.+.5,.5-asinh(tan(radians(ll.y)))/6.28318530718)*2048.;
   vec2 delta=mercator-streetCenter.xy;
   delta.x=mod(delta.x+1024.,2048.)-1024.;
   float blend=streetCenter.z*(1.-smoothstep(.77,1.44,max(abs(delta.x),abs(delta.y))));
   if(blend>.0){
    vec2 uv=delta/3.+.5;
    float lod=clamp(log2(footprint*87.),.0,4.);
    vec2 strip=textureLod(streetField,uv,lod).rg;
    vec2 nearGlow=textureLod(streetField,uv,max(1.48,lod)).rg;
    vec2 farGlow=textureLod(streetField,uv,max(3.21,lod)).rg;
    vec3 lamps=mix(vec3(1.,.672,.351),vec3(.891,.952,1.),smoothstep(.52,.964,h));
    vec3 diffused=lamps*(nearGlow.r*.26+nearGlow.g*.46)+sodium*(farGlow.r*.21+farGlow.g*.32);
    vec3 direct=lamps*(strip.r*.51+strip.g*2.7);
    roads=blend*(diffused+direct*flatLand);
    points*=1.-.77*blend;
   }
  }
  float blocks=.021+.023*v+.022*h;
  glow+=level*coast*(roads*(.32+.68*local)+points*local*flatLand+district*blocks*(.32+.68*local));
 }
 return glow*(edge*exp(-distanceKm*optical*.44)*nightCenter.z);
}
vec3 surfaceLight(vec3 ground,float gold,float day){
  float desat=dot(ground,vec3(.27,.55,.18));
  vec3 land=mix(ground,vec3(desat),.08)*vec3(.934,.97,1.04)+vec3(.012,.018,.036);
  land*=mix(vec3(1.),vec3(1.09,.868,.764),gold);
  return mix(land*vec3(.119,.175,.273),land,day);
}
`
