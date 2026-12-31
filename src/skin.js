// Calibrated to the 512-unit projection of the A320's airframe material.
// The longitudinal lap lines and flush rivets are illustrative. Transverse
// rows are centred on the gaps between the actual glazing surrounds.
export const skinScale={across:13.353,down:16.04,starboard:.146,x:213.306,y:112.477}
export const frameBreaks=[45,57.5,79.7,130.49,166.1,187.12,217.45,267.51,296.14,324.49,360.1,382,409,438,476]
export const longBreaks=[42,49.5,57.7,68.2,78]
const distance=(coord,values)=>values.map(v=>'abs('+coord+'-'+v.toFixed(3)+')').reduce((a,b)=>'min('+a+','+b+')')
export const skinShader=`
 float skinRelief=0.,skinRough=0.;
 #ifdef USE_MAP
 {
  vec2 s=vMapUv*512.;
  if(s.y>121.)s=vec2(512.-${skinScale.starboard}-s.x,s.y-87.);
  vec2 scale=vec2(${skinScale.across},${skinScale.down});
  vec2 m=s/scale;
  vec2 fw=max(vec2(.00003),fwidth(m));
  float pixel=max(fw.x,fw.y);
  float mask=smoothstep(29.,39.,s.x)*(1.-smoothstep(469.,485.,s.x))*(1.-smoothstep(93.,100.,s.y));
  // Do not engrave the secondary geometry of moving doors or door decals.
  float door=min(abs(s.x-68.75),abs(s.x-396.75));
  float covers=max(door-5.7,abs(s.y-63.7)-14.8);
  float exits=max(min(abs(s.x-194.325),abs(s.x-205.525))-3.55,abs(s.y-64.65)-8.);
  mask*=smoothstep(0.,.39,min(covers,exits));
  vec2 side=vec2(${distance('s.x',frameBreaks)},${distance('s.y',longBreaks)})/scale;
  float line=min(side.x,side.y);
  float blur=side.x<side.y?fw.x:fw.y;
  // Filter in metres on the skin. A seam narrower than a pixel still
  // covers only a fraction of that pixel, even at grazing incidence.
  float gap=1.-smoothstep(.0001,.0011+blur*.62,line);
  gap*=min(1.,.0028/(blur+.0006));
  float edge=1.-smoothstep(0.,.005+blur*.6,line);
  float detail=1.-smoothstep(.004,.015,pixel);
  // These two runs have the same nominal 533.4 mm pitch. The exits
  // interrupt that cadence, so the second run restarts aft of them.
  float frameU=s.x<199.?87.74:217.53;
  float within=s.x<199.?13.:21.;
  float index=clamp(floor((s.x-frameU)/7.123+.5),0.,within);
  float frame=abs(s.x-(frameU+index*7.123))/scale.x;
  vec2 crossDist=abs(side-vec2(.016,.017));
  if(side.x>.065)crossDist.x=min(crossDist.x,frame);
  vec2 interval=vec2(.032,.034);
  vec2 station=(fract(m.yx/interval+.5)-.5)*interval;
  float r=min(length(vec2(crossDist.x,station.x)),length(vec2(crossDist.y,station.y)));
  float head=1.-smoothstep(.0022,.0035+pixel*.41,r);
  float rim=1.-smoothstep(.00016,.00059+pixel*.49,abs(r-.0028));
  float seat=1.-smoothstep(0.,.0078,r);
  float small=mask*detail;
  diffuseColor.rgb*=1.-mask*(.365*gap+.029*edge*detail)-small*(.066*head+.104*rim);
  skinRelief=-small*(.000125*edge+.000041*seat+.000021*rim);
  skinRough=small*(.04*seat+.055*edge);
 }
 #endif
`
