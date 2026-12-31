// Port = negative X, Y points up and Z aft. These local coordinates belong
// to the fence-tip A320. See Airbus A320 AC 2-10-0 and A320-family XMLs/A320.xml.
// The five existing bulbs are slightly offset so their own housing doesn't
// occlude the light. The other locations are estimated on the outer skin.
const white=[1,.98,.92],red=[1,.018,.006],green=[.02,1,.083]
export const a320Lights=[
 {k:'nav',p:[-17.095,2.966,4.846],col:red},
 {k:'nav',p:[17.095,2.966,4.846],col:green},
 {k:'nav',p:[.05,3.54,21.763],col:white},
 {k:'beacon',p:[0,4.642,-.048],col:red},
 {k:'beacon',p:[0,.042,.18],col:red},
 {k:'strobe',p:[-.05,3.54,21.765],col:white},
 ...[-1,1].flatMap(sign=>[
  {k:'strobe',p:[sign*17.081,3.498,5.84],col:white},
  {k:'landing',p:[sign*3.16,1.10,-2.47],col:[1,.928,.763]}
 ])
]

// CRJ900.xml also lists two "landing light (inside)" instances. Their
// landing-wing-inside.xml selects the cockpit view only. The exterior has
// two LandingLtGlass surfaces and one light on the retracting nose gear.
// Positions in metres, just ahead of the glass measured on the export.
export function exteriorLights(meta){
 const lights=meta.lights||[]
 if(meta.airframe!=='crj900'||!meta.grid)return lights
 const fixed=[]
 for(const l of lights){
  if(l.k!=='landing'){fixed.push(l);continue}
  if(l.side==='C'){
   fixed.push({...l,gearOnly:true,diameter:.115})
  }else if(Math.abs(l.p[0])<2.1){
   fixed.push({...l,p:[Math.sign(l.p[0])*1.81,1.395,15.982],diameter:.155})
  }
 }
 return fixed
}

// The small hot core is brightest head-on. Only weak scattered light
// reaches a side observer. Use the same beam shape in both viewers.
export function beamPower(cosine){
 const facing=Math.max(0,Math.min(1,cosine))
 return facing*(.18+.82*facing**5)
}

// Draw the actual luminous disc on the sloping cover. A facing sprite
// alone gets sliced in half by the glass as the viewer moves around it.
export function crjReflector(material,grid,level){
 material.color.set(0x394751);material.metalness=.37;material.roughness=.16
 material.customProgramCacheKey=()=> '3dair-crj-reflector-1'
 material.onBeforeCompile=shader=>{
  shader.uniforms.lampGrid={value:grid}
  shader.uniforms.lampLevel=level
  shader.vertexShader='uniform vec4 lampGrid; varying vec2 bulb; varying float facingLamp;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   vec3 local=position*lampGrid.w+lampGrid.xyz;
   bulb=vec2((abs(local.x)-1.81)*1.14,local.y-1.395)/.0775;
   vec3 forward=normalize(mat3(modelMatrix)*vec3(0.,-.105,-1.));
   vec3 eye=cameraPosition-(modelMatrix*vec4(position,1.)).xyz;
   facingLamp=max(0.,dot(forward,normalize(eye)));`)
  shader.fragmentShader='uniform float lampLevel; varying vec2 bulb; varying float facingLamp;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',`
   #include <emissivemap_fragment>
   float r=length(bulb);
   float edge=clamp(fwidth(r)*.65,.018,.7);
   float lens=1.-smoothstep(.85-edge,.85+edge,r);
   float rim=1.-smoothstep(1.-edge,1.+edge,r);
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.39,.425,.45),rim*.81);
   float gain=lampLevel*facingLamp*(.18+.82*pow(facingLamp,5.));
   totalEmissiveRadiance+=vec3(1.,.945,.84)*gain*lens*(1.9+3.4*exp(-r*r*5.));`)
 }
}
// On this configuration extending the slats illuminates the vertical tail.
// Actual switch state isn't broadcast. The elliptical footprint approximates
// the two lamps on the horizontal stabilizer, with a warmer white at night.
export function logoPower(day,flaps){
 const extended=Math.max(0,Math.min(1,flaps*2.5))
 return extended*extended*(3-2*extended)*(1-day)**2
}
export function finProjection(meta){
 if(meta.airframe==='a320-fence')return [-10.479,-21.744,1]
 if(!['a319','a320','a20n','a321','a21n'].includes(meta.airframe)||!meta.grid)return null
 const [,up,aft,scale]=meta.grid
 return [up-meta.dims.H,aft-meta.dims.L,scale]
}
export const logoShader=`
 if(logoLamp.w>0.){
  float up=tailCoord.x, aft=tailCoord.y;
  vec2 spot=vec2((aft+3.24-.47*(up+3.25))/3.05,(up+3.25)/4.3);
  float mask=smoothstep(-6.11,-5.35,up)*smoothstep(-8.1,-6.2,aft);
  float energy=.55*mask*exp(-dot(spot,spot)*1.23)*logoLamp.w;
  totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.901,.768)*energy;
 }`
