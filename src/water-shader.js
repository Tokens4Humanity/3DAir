// Both views use the same local water, wind and shoreline. The eye and
// surface point are supplied by each camera in ellipsoid kilometres.
export const waterShader=`
uniform vec3 lightDir;
uniform vec2 anchor;
uniform float heightKm;
float hash(vec2 p){
 vec3 v=fract(p.xyx*vec3(.1031,.1030,.0973));
 v+=dot(v,v.yzx+33.33);
 return fract((v.x+v.y)*v.z);
}
float noise(vec2 p){
 vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);
 return mix(mix(hash(i),hash(i+vec2(1.,0.)),u.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),u.x),u.y);
}
// Independent OSM coastline. A soft collar leaves the original shoreline
// intact. Compare against local sea level, accounting for Earth's curvature,
// so that bridges, elevated structures and vessels can occlude the surface.
uniform sampler2D seaField;
uniform vec4 seaCenter;
uniform vec3 seaWind;
vec3 seaSurface(vec3 image,vec3 ray,vec3 p,float range,vec3 horizon,vec3 zenith,float cloud,float pixelAngle){
 float height=(heightKm+ray.z*range)*1000.+range*range*(1.-ray.z*ray.z)*.07848-seaCenter.w;
 float level=1.-smoothstep(3.,10.,height);
 if(level<=0.)return image;
 vec2 ll=degrees(vec2(atan(p.y,p.x),atan(p.z*1.006739497,length(p.xy))));
 vec2 off=ll-seaCenter.xy;
 off.x=mod(off.x+180.,360.)-180.;
 float edge=1.-smoothstep(.76,.993,max(abs(off.x),abs(off.y)));
 if(edge<=0.)return image;
 vec2 st=.5+vec2(off.x,-off.y)*.5;
 float outside=textureLod(seaField,st,0.).r;
 float outer=textureLod(seaField,st,1.52).r;
 float depth=smoothstep(.64,.99,outside)*smoothstep(.42,.96,outer);
 if(depth<=.001)return image;
 // Wind streaks stay locked to Earth when the camera orbits. Fade out
 // wavelengths smaller than a screen pixel at grazing angles.
 // Use the same nondegenerate local east/north basis as the clouds. A
 // projection of ECEF onto a fixed 2D plane collapses at some longitudes.
 vec2 water=anchor+ray.xy*range;
 vec2 wind=seaWind.xy,across=vec2(-wind.y,wind.x);
 vec2 uv=vec2(dot(water,across),dot(water,wind)-seaWind.z);
 float angle=clamp(-ray.z-range/6371.,.015,1.);
 float footprint=range*pixelAngle/angle;
 float longWave=noise(uv*vec2(2.1,5.3))-.5;
 float ripple=footprint>=.019?0.:(noise(uv*vec2(34.,105.)+longWave)-.5)*(1.-smoothstep(.003,.019,footprint));
 float chop=footprint>=.0048?0.:(noise(mat2(.91,.42,-.42,.91)*uv*vec2(127.,374.)+ripple)-.5)*(1.-smoothstep(.0008,.0048,footprint));
 float slope=ripple*.047+chop*.065+longWave*.012;
 float grazing=clamp(1.-angle+slope,0.,1.);
 float fresnel=.022+.978*pow(grazing,5.);
 vec3 surface=vec3(.059,.202,.253)+vec3(.011,.022,.024)*longWave;
 vec3 sky=mix(zenith,horizon,exp(-4.3*angle));
 vec3 reflection=mix(surface,sky,min(.84,.80*sqrt(fresnel)));
 float alignment=max(.0,dot(normalize(vec3(ray.xy,-ray.z+slope)),lightDir));
 float sparkle=pow(alignment,310.)*(.46+.76*ripple+.63*chop);
 reflection+=vec3(1.,.925,.753)*sparkle*(1.-.91*cloud)*smoothstep(-.012,.05,lightDir.z);
 return mix(image,reflection,.905*seaCenter.z*edge*level*depth);
}
`
