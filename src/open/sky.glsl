precision highp float;
precision highp int;
precision highp sampler2D;
uniform mat3 eyeToEarth;
uniform vec3 eyeKm;
uniform vec2 tanHalf;
uniform float logFar;
uniform float viewportHeight;
uniform vec2 shift;
uniform float flightHeight;
out vec4 out_FragColor;
// Treat the terrain depth as the end of each scattering ray. Distances in km.
// Cloud cover is a regional estimate. Cloud shapes are procedural, fixed in world space.
uniform sampler2D colorTexture;
uniform sampler2D depthTexture;
uniform sampler2D shadowMask;
uniform vec4 contactA;
uniform vec4 contactB;
uniform vec4 contactC;
uniform sampler2D aircraftMapA;
uniform sampler2D aircraftMapB;
uniform sampler2D aircraftMapC;
uniform float trafficAspect;
// Sample only inside this aircraft's tight frustum. The centre range is
// the depth proxy, with its own perspective, orientation and silhouette.
void traffic(in vec2 uv,in vec4 box,in sampler2D atlas,inout float dist,inout vec4 hit){
 if(box.w<=.0||box.w>=dist)return;
 vec2 at=(uv-box.xy)*vec2(trafficAspect,1.)/box.z+.5;
 if(any(greaterThan(abs(at-.5),vec2(.5))))return;
 float lod=max(.0,log2(float(textureSize(atlas,0).y)/(box.z*viewportHeight)));
 vec4 texel=textureLod(atlas,at,lod);
 if(texel.a<.004)return;
 hit=texel;
 dist=box.w;
}
uniform vec3 eyeLocal;
uniform vec3 maskX;
uniform vec3 maskY;
uniform vec2 shadowInfo;
uniform vec3 upEye;
uniform vec3 eastEye;
uniform vec3 northEye;
uniform float overcast;
uniform float visibilityKm;
uniform int cloudCount;
uniform vec4 deck0;
uniform vec4 deck1;
uniform vec4 deck2;
uniform vec4 deck3;
uniform vec4 deck4;
in vec2 v_textureCoordinates;
// SHARED_WATER
// SHARED_GROUND
float fbm(vec2 p){
 mat2 m=mat2(1.64,1.21,-1.21,1.64);
 float v=.48*noise(p);p=m*p+.27;
 v+=.26*noise(p);p=m*p+.85;
 v+=.14*noise(p);p=m*p-.35;
 v+=.08*noise(p);p=m*p-.16;
 v+=.04*noise(p);return v;
}
float planeDistance(float delta,float z){
 float d=z*z+2.*delta/6371.;
 if(d<=0.)return -1.;
 float r=sqrt(d);
 if(delta>=0.)return z>=0.?2.*delta/max(.0000001,r+z):6371.*(r-z);
 return z<0.?2.*delta/(z-r):-1.;
}
uniform sampler2D volumeAtlas;
vec3 volumeSample(vec3 uvw){
 vec3 p=fract(uvw)*96.;
 float a=floor(p.z),b=mod(a+1.,96.);
 vec2 uv0=(vec2(mod(a,12.),floor(a/12.))*98.+vec2(1.5)+p.xy)/vec2(1176.,784.);
 vec2 uv1=(vec2(mod(b,12.),floor(b/12.))*98.+vec2(1.5)+p.xy)/vec2(1176.,784.);
 return mix(texture(volumeAtlas,vec2(uv0.x,1.-uv0.y)).rgb,texture(volumeAtlas,vec2(uv1.x,1.-uv1.y)).rgb,fract(p.z));
}
// March a finite, curved atmospheric shell. Each sample has an independent
// noise coordinate in three dimensions. The sun ray evaluates local occlusion.
vec4 deckScatter(vec3 ray,float h,float limit,float height,float halfDepth,int k,float cover,vec3 horizon,vec3 glow,float day,float forward){
 float z=ray.z,delta=height-h;
 // Intersect both boundaries of a curved layer. The near integration
 // interval stays continuous across the horizon while flying inside.
 float low=planeDistance(delta-halfDepth,z);
 float top=planeDistance(delta+halfDepth,z);
 bool inside=abs(delta)<=halfDepth;
 bool above=delta<0.;
 if(!inside&&((above&&top<0.)||(!above&&low<0.)))return vec4(0.);
 float start=inside?0.:(above?top:low);
 float end=inside?(low>=0.?min(low,top):top):(above?(low<0.?-12742.*z-top:low):top);
 float proximity=1.-smoothstep(.0,3.8,max(0.,start));
 end=min(limit,min(172.,end));
 // The weighted distance is never shorter than the entry distance.
 // The layer has zero opacity past the end of its distance fade.
 if(start>=end||start<0.||start>=(k==2?86.:153.))return vec4(0.);
 float du=abs(z+(start+end)*.5/6371.);
 bool high=k==2;
 // Shorter first steps inside the cloud preserve near-camera structure.
 float range=end-start;
 vec2 mid=anchor+ray.xy*(start+min(.5*range,4.0));
 float warp=noise(mid*.021+float(k)*13.);
 float distribution=fbm(mid*.025+vec2(float(k)*4.,1.4));
 float highFade=high?.77*smoothstep(.011,.248,du+.061*(distribution-.48)):1.;
 if(highFade==0.)return vec4(0.);
 float cutoff=mix(.748,.292,cover)+.42*(.49-distribution);
 if(high)cutoff+=.109;
 // Separating the broad cover from local moisture leaves clear corridors
 // between cloud banks and gives broken cloud fields a less uniform base.
 else cutoff+=.029+.11*(.43-warp);
 // At grazing angles a thin deck can extend for tens of kilometres.
 // Keep the near samples at a fixed distance from the entrance. Changing
 // the far endpoint must not drag every sample through the noise volume.
 bool shallow=!high&&cover>.1&&start<14.&&du<.25&&range>1.;
 int steps=high?8:(shallow?23:(proximity>.01?16:13));
 float localStep=.039+.013*min(8.,start);
 float next=0.;
 float curved=proximity*smoothstep(1.,9.,range)*.998;
 float jitter=hash(gl_FragCoord.xy);
 float jitterOffset=.5+(shallow?.28:.29+.18*smoothstep(.04,.31,du))*(jitter-.5);
 vec2 baseOffset=vec2(.13,.21)*warp+vec2(.35,.47)*fract(height*.49);
 float density=0.,sunlight=0.,depth=0.,heightWeight=0.;
 vec3 lightOffset=vec3(lightDir.xy*.021,lightDir.z*.052);
 float phase=pow(forward,12.);
 for(int j=0;j<23;j++){
  if(j>=steps||density>.997)break;
  float ds,d;
  if(shallow){
   if(next>=range)break;
   ds=min(range-next,localStep);
   d=start+next+jitterOffset*ds;
   next+=ds;
   localStep*=1.397;
  }else{
   vec2 stepRange=vec2(float(j),float(j+1))/float(steps);
   stepRange=mix(stepRange,stepRange*stepRange*stepRange,curved);
   ds=range*(stepRange.y-stepRange.x);
   d=start+range*stepRange.x+jitterOffset*ds;
  }
  float u=(h+d*z+d*d/12742.-height)/halfDepth;
  // Even the largest perturbation of u cannot make this part of
  // the profile visible. Avoid all texture fetches for empty space.
  if(u<-.987||u>.966)continue;
  vec2 p=anchor+d*ray.xy;
  vec3 q=vec3(p*(k==0?.060:.041),u*.113+float(k)*.305);
  q.xy+=baseOffset;
  if(!high&&d<4.){
   vec3 drift=volumeSample(q*3.1+vec3(.385,.81,.39));
   q+=(drift-.5)*.032*(1.-smoothstep(1.,4.,d));
  }
  if(high){
   q.xy=mat2(.012,.035,-.009,.047)*p+vec2(.13,.24)*warp+u*vec2(.025,-.014);
   q.z=u*.067+.137;
  }
  vec3 field=volumeSample(q);
  // Reuse the same 3D cell that drives local density to vary the
  // condensation level within the station's reported layer.
  if(!high)u+=.47*(field.b-.5)*max(0.,1.-u*u);
  float profile=smoothstep(-1.,-.53,u)*(1.-smoothstep(-.17,1.,u));
  if(profile<.006)continue;
  float core=(high?.85:.66)*field.r+(high?.15:.34)*field.g;
  float amount=core-cutoff-(high?.29:.335)*(1.-profile);
  float erosion=1.18-abs(u)*.21;
  if(amount<-.093)continue;
  float micro=volumeSample(q*3.84+field.g*.08).b;
  float body=smoothstep(-.054,.185,amount+erosion*(.119*(field.b-.5)+.138*(micro-.5)));
  if(body<.002)continue;
  vec3 top=volumeSample(q+lightOffset);
  float shadow=mix(top.r,top.g,.35)-cutoff-.22*(1.-profile);
  float edge=smoothstep(-.04,.26,shadow);
  float gradient=core-mix(top.r,top.g,.35);
  float second=0.;
  if(!high){
   vec3 field2=volumeSample(q+lightOffset*2.9);
   float incoming=mix(field2.r,field2.g,.35)-cutoff-.31*max(0.,u+lightDir.z*.79);
   second=smoothstep(-.05,.23,incoming);
  }
  float shade=clamp(.88-.53*edge-.24*second+gradient*1.03+.132*u,0.,1.);
  float energy=mix(.338,.93,shade)+.32*phase*(1.-edge);
  if(!high&&d<3.){
   // Diffuse sky fill and short-range irregularities in cloud transmission.
   float fine=volumeSample(q*9.7).g-.5;
   float local=.33+.22*smoothstep(-.9,.86,u)+.15*ray.z+.13*phase;
   local+=.15*(.5-top.r)+.122*(micro-.5)+.07*fine;
   energy=mix(energy,.31*energy+.69*local,1.-smoothstep(.24,2.9,d));
  }
  float a=1.-exp(-ds*body*(high?.23:3.36));
  float weight=a*(1.-density);
  depth+=d*weight;heightWeight+=u*weight;
  sunlight+=energy*weight;
  density+=weight;
 }
 if(density<.001)return vec4(0.);
 float dist=depth/density;
 float value=sunlight/density;
 value*=mix(.77,1.,smoothstep(-.2,.13,lightDir.z));
 if(!high)value*=.88+.12*smoothstep(-.64,.18,heightWeight/density);
 vec3 base=mix(vec3(.24,.325,.45),vec3(1.085,1.095,1.12),clamp(value+(high?.16:0.),0.,1.));
 float direct=(.11+.7*smoothstep(.15,4.,dist))*(.44+.56*smoothstep(.20,.78,value));
 base*=mix(vec3(1.),glow,direct);
 base=mix(base*vec3(.085,.132,.224),base,day);
 base=mix(base,horizon,smoothstep(6.,96.,dist)*.92);
 float fade=1.-smoothstep(high?16.:40.,high?86.:153.,dist);
 // A long ray near the horizon samples several kilometres of humid air.
 // Blend the distance haze before the far cloud layer becomes undersampled.
 float mist=(1.-smoothstep(.0,.093,du))*smoothstep(.15,5.8,dist);
 float humid=1.-exp(-dist*.53/max(visibilityKm,7.));
 base=mix(base,horizon,1.-(1.-.8*mist)*(1.-humid));
 fade*=highFade;
 return vec4(base,clamp(density*fade*smoothstep(.01,.12,cover),0.,1.));
}

// The last visible ridge and the clear sky beside it receive the same
// directional haze. Only the solar disc disappears behind solid ground.
vec3 skyLight(vec3 horizon,vec3 zenith,vec3 sunTint,float elevation,float mu,float visibleSun){
 float grad=1.-exp(-4.3*max(elevation,0.));
 vec3 col=mix(horizon,zenith,pow(grad,.82));
 float glow=.13*pow(mu,5.)+.39*pow(mu,92.);
 return col+sunTint*glow*visibleSun*smoothstep(-.032,.003,elevation);
}

void main(){
 vec2 uv=v_textureCoordinates;
 #ifdef OVERHEAD
  vec2 p=uv-.5;
  if(dot(p,p)>.25)discard;
  uv=p*.96+.5+shift;
 #endif
 vec4 pixel=texture(colorTexture,uv);
 vec3 ground=pixel.rgb;
 float depth=texture(depthTexture,uv).r;
 vec3 view=normalize(vec3((uv*2.-1.)*tanHalf,-1.));
 vec3 ray=vec3(dot(view,eastEye),dot(view,northEye),dot(view,upEye));
 float z=ray.z;
 float h=max(flightHeight,.03);
 float range=(exp2(depth*logFar)-1.)*.001/(-view.z);
 float angle=2.*tanHalf.y/viewportHeight;
 vec3 relative=eyeToEarth*view*range;
 float dip=sqrt(2.*h/6371.);
 bool sky=depth>=.999999||depth<=.000001;
 float mu=clamp(dot(ray,lightDir),0.,1.);
 float shade=smoothstep(.7,1.,overcast)*(1.-smoothstep(2.6,6.,h));
 float solar=lightDir.z+dip;
 float day=smoothstep(-.14,.095,solar);
 float gold=(1.-smoothstep(.035,.41,solar))*smoothstep(-.17,-.015,solar)*(1.-.7*shade);
 float visibleSun=smoothstep(-.006,.004,solar);
 float facing=pow(mu,4.);
 vec3 horizon=mix(vec3(.74,.858,.958),vec3(.98,.947,.895),facing*.9);
 horizon=mix(horizon,mix(vec3(.965,.696,.566),vec3(1.,.823,.543),facing),gold);
 horizon=mix(horizon,vec3(.69,.733,.77),.74*shade);
 horizon=mix(vec3(.075,.118,.213),horizon,day);
 vec3 zenith=mix(vec3(.16,.42,.71),vec3(.038,.157,.381),smoothstep(.0,12.,h));
 zenith=mix(vec3(.009,.027,.077),zenith,day);
 vec3 sunTint=mix(vec3(1.,.984,.953),vec3(1.,.696,.377),gold);
 vec3 col=horizon;
 if(!sky){
  if(seaCenter.z>.0&&range<95.)ground=seaSurface(ground,ray,eyeKm+relative,range,horizon,zenith,shade,angle);
  #ifndef OVERHEAD
  if(shadowInfo.x>.0&&range<6.){
   vec3 local=eyeLocal+ray*range*1000.;
   float shadowDistance=-dot(local,lightDir);
   vec2 st=vec2(dot(local,maskX),dot(local,maskY))*shadowInfo.y+.5;
   // A low aircraft can extend sunward beyond the plane through its
   // centre. Let the forward fuselage and nose wheel cast onto the strip.
   if(local.z<0.&&shadowDistance*shadowInfo.y>-.45&&all(lessThan(abs(st-.5),vec2(.5)))){
    // The solar disc subtends about 0.53 degrees. Penumbra grows with
    // distance along the sun ray. Sample the filtered silhouette in metres.
    float radius=max(.0006,(-local.z/max(.04,lightDir.z))*.00465*shadowInfo.y);
    float lod=clamp(log2(512.*radius*1.31),0.,7.);
    vec2 delta=radius*vec2(.41,.19);
    float cover=textureLod(shadowMask,st+delta,lod).r+textureLod(shadowMask,st-delta,lod).r;
    delta=vec2(-delta.y,delta.x);
    cover+=textureLod(shadowMask,st+delta,lod).r+textureLod(shadowMask,st-delta,lod).r;
    ground*=1.-vec3(1.,.945,.84)*cover*.25*shadowInfo.x;
   }
  }
  #endif
  // The open surface stores illustrative window light in alpha.
  vec3 land=surfaceLight(ground,gold,day)+pixel.a*vec3(.79,.61,.37)*pow(1.-day,1.45);
  #ifdef OVERHEAD
  float optical=.024;
  col=land;
  #else
  float thickness=clamp(39./max(visibilityKm,8.),.61,2.4);
  float optical=mix(.069,.014,smoothstep(.15,10.5,h))*thickness;
  // Horizon rays spend a longer fraction in the dense lower atmosphere.
  float grazing=(1.-smoothstep(.012,.12,abs(z+dip)))*(1.-smoothstep(1.6,8.,h));
  float f=1.-exp(-range*optical*(1.+grazing*.59));
  vec3 scatter=mix(vec3(.034,.079,.153),mix(vec3(.466,.625,.794),vec3(.748,.565,.487),gold),day);
  if(f>.19)scatter=mix(scatter,skyLight(horizon,zenith,sunTint,z+dip,mu,visibleSun),smoothstep(.19,.984,f));
  col=mix(land,scatter,f);
  #endif
  if(nightCenter.z>.0&&day<.998&&range<235.)col+=nightEmission(eyeKm,relative,range,optical,z,angle)*pow(1.-day,1.38);
 }else{
  col=skyLight(horizon,zenith,sunTint,z+dip,mu,visibleSun);
  float disc=.61*pow(mu,4200.)+1.6*smoothstep(.999984,.999992,mu);
  col+=sunTint*disc*visibleSun*smoothstep(-.006,.001,z+dip);
 }
 #ifndef OVERHEAD
 float maxRay=sky?300.:range;
 if(contactA.w+contactB.w+contactC.w>0.){
  vec4 hit=vec4(0.);
  traffic(uv,contactA,aircraftMapA,maxRay,hit);
  traffic(uv,contactB,aircraftMapB,maxRay,hit);
  traffic(uv,contactC,aircraftMapC,maxRay,hit);
  if(hit.a>.0){
   vec3 x=hit.rgb/hit.a*(1.04+.26*(1.-day));
   vec3 plane=pow(clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0.,1.),vec3(.4545));
   float haze=mix(.069,.014,smoothstep(.15,10.5,h))*clamp(39./max(visibilityKm,8.),.61,2.4);
   plane=mix(plane,horizon,1.-exp(-haze*maxRay));
   col=mix(col,plane,hit.a);
  }
 }
 // Active layers arrive in ascending height order from the weather update.
 vec4 layers[5]=vec4[5](deck0,deck1,deck2,deck3,deck4);
 vec3 clouds=vec3(0.);
 float throughput=1.;
 for(int i=0;i<5;i++){
  if(i>=cloudCount||throughput<.004)break;
  vec4 layer=layers[z>0.?i:cloudCount-1-i];
  vec4 cloud=deckScatter(ray,h,maxRay,layer.x,layer.y,int(layer.w),layer.z,horizon,sunTint,day,mu);
  clouds+=throughput*cloud.a*cloud.rgb;
  throughput*=1.-cloud.a;
 }
 col=clouds+col*throughput;
 col+=(hash(gl_FragCoord.xy)-.5)*.004;
 #endif
 out_FragColor=vec4(col,1.);
}
