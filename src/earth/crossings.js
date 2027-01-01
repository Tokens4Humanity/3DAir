// Tower centres and heights from Overture Maps 2026-12-16.0 and
// OpenStreetMap contributors, ODbL 1.0. See docs/SOURCES.md for provenance.
// The EGM96 separation at the midpoint puts each span on the water datum.
// Approach runs and deck widths are estimates. These are visual landmarks.
export const crossings=[
 {name:'Brooklyn',west:[40.707269,-73.998335],east:[40.704103,-73.994355],
  geoid:-32.76,height:82.9,clearance:41.15,deck:26,runs:[870,726],stone:true},
 {name:'Manhattan',west:[40.708812,-73.99149],east:[40.705116,-73.989436],
  geoid:-32.75,height:102,clearance:41,deck:36,runs:[846,922],steel:0x526d87},
 {name:'Williamsburg',west:[40.714395,-73.97482],east:[40.712758,-73.969459],
  geoid:-32.7,height:94,clearance:41.15,deck:36,runs:[805,1040],steel:0x777776}
]
export function replacesTower(p,{lat,lon}){
 return p.class==='bridge_structure'&&crossings.some(c=>Math.abs(c.height-p.height)<4&&
  [c.west,c.east].some(([a,b])=>Math.abs(lat-a)<.00018&&Math.abs(lon-b)<.00022))
}
