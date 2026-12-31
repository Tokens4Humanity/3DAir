// The reverse-projected paint sheets contain ground shadows, parts of the
// photographed wing and UV-edge padding. Cover just those patches using
// rest coordinates, so the colour follows the hinges throughout the stroke.
// Distances here refer to these specific FlightGear conversions, in metres.
const coats={
 '3dair/a223-jbu-rb':[/^(delta|cs300)_surface$/,'jetblue'],
 '3dair/b763f-ups-rb':[/^FDX_surface\.002$/,'ups'],
 '3dair/b763-jal-rb':[/^DAL_surface\.002$/,'jal'],
 'b763/delta':[/^DAL_surface\.002$/,'delta']
}
export function lowerBody(m,meta){
 const coat=coats[meta.selector]
 if(!coat||!coat[0].test(m.name)||!m.map)return
 const [x,y,z,scale]=meta.grid
 m.userData.underside={key:coat[1],origin:[x,y,z,scale]}
}
const repair={
 jetblue:`
  float taper=max(z-27.25,0.);
  float curve=.216*taper+(.20*smoothstep(29.,34.,z));
  float rise=.64*(1.-smoothstep(-.4,3.8,z));
  float height=y-curve-rise;
  float endTaper=.88*(1.-smoothstep(.35,2.34,z))+.7*smoothstep(35.2,37.8,z);
  float navy=1.-smoothstep(2.07,2.092,height+endTaper);
  vec3 clean=mix(vec3(.77,.782,.791),vec3(.006,.013,.043),navy);
  float mask=(1.-smoothstep(2.48,2.96,min(y,height+.23)))*(1.-smoothstep(1.75,2.1,x));
  mask=max(mask,(1.-smoothstep(2.22,2.66,height))*(1.-smoothstep(1.6,1.95,x)));
  mask*=1.-smoothstep(37.,37.6,z);
  diffuseColor.rgb=mix(diffuseColor.rgb,clean,mask);
 `,
 delta:`
  // A black strip of UV padding on the lower radome, ahead of the
  // dark blue belly paint. Preserve panel lines on both flanks.
  float strip=(1.-smoothstep(.58,1.04,x))*(1.-smoothstep(5.33,5.84,z))*smoothstep(.98,1.7,z);
  strip*=1.-smoothstep(3.43,3.8,y);
  float reflectance=.305+.054*x+.11*(1.-smoothstep(1.,2.85,z));
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(reflectance,reflectance+.006,reflectance+.002),strip);
 `,
 ups:`
  float rise=1.84*(1.-smoothstep(-1.6,6.65,z));
  float height=y-rise;
  float fairing=smoothstep(14.,21.,z)*(1.-smoothstep(28.,33.75,z));
  float mask=(1.-smoothstep(3.45+.06*fairing,4.32+.14*fairing,min(y,height+.12)));
  mask*=1.-smoothstep(2.46+.33*fairing,2.98+.45*fairing,x);
  // Preserve the gold sweep and the dark tail.
  float sweep=z+3.46*(y-2.12);
  mask*=1.-smoothstep(39.1,42.7,sweep);
  vec3 paint=mix(vec3(.64,.66,.695),vec3(.753,.768,.786),smoothstep(2.,3.8,height));
  diffuseColor.rgb=mix(diffuseColor.rgb,paint,mask);
 `,
 jal:`
  float height=y-.214*max(z-39.0,0.)-1.6*(1.-smoothstep(-.4,6.5,z));
  float mask=(1.-smoothstep(3.0,4.0,height))*(1.-smoothstep(2.61,3.21,x));
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.85,.87,.88),mask);
 `
}
export function lowerBodyFragment(key){
 return `
 #ifdef USE_MAP
 if(neutralFinish<.5){
  float x=abs(lowerPoint.x),y=lowerPoint.y,z=lowerPoint.z;
  ${repair[key]}
 }
 #endif
 `
}
