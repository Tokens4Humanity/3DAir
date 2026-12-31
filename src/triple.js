import {Color} from 'three'
// These 1k paint kits bake a second windscreen onto the outer skin.
// Match the kit, the material and the skin datum, then cover only the
// obsolete marks. The actual six glazings and trim stay separate.
const inks={
 '3dair/b77f-fdx-rb':0xdadada,
 '3dair/b772-baw-rb':0xfefefe,
 '3dair/b77w-aca-rb':0xf5f2ee,
 '3dair/b77w-anz-rb':0x15171d
}
export function noseRepair(node,selector,neutral){
 const m=node.material
 if(!Object.hasOwn(inks,selector)||m.name!=='AFR1blanc_surface'||m.map?.image?.width!==1024)return
 m.userData.renew={origin:{value:node.position.clone()},scale:{value:node.scale.clone()},coat:{value:new Color(inks[selector])},neutral}
}
export const noseFragment=`
 vec3 skin=mix(noseColor,vec3(.785,.813,.85),noseNeutral);
 float radome=1.-smoothstep(.963,1.116,bodyPoint.z);
 float frame=(1.-smoothstep(3.36,3.72,bodyPoint.z))*smoothstep(5.81,5.94,bodyPoint.y)*(1.-smoothstep(6.89,7.1,bodyPoint.y));
 float repaint=max(radome,frame);
 #ifdef USE_MAP
  // The two flanks and the crown are three separate islands on this UV.
  vec2 tex=vMapUv*1024.;
  float flank=min(abs(tex.y-51.),abs(tex.y-179.));
  float side=(1.-smoothstep(93.,97.,tex.x))*(1.-smoothstep(15.,18.,flank));
  float top=(1.-smoothstep(49.,57.,tex.x))*(1.-smoothstep(33.,39.,abs(tex.y-320.)));
  repaint=max(repaint,max(side,top));
 #endif
 diffuseColor.rgb=mix(diffuseColor.rgb,skin,repaint);
`
