const sources={
 mapterhorn:['Mapterhorn & sources','https://mapterhorn.com/attribution/'],
 usgs:['USGS · USDA NAIP','https://www.usgs.gov/programs/national-geospatial-program/national-map'],
 nj:['NJ Office of GIS 2020 · adapted by 3DAir','https://nj.gov/njgin/edata/imagery/'],
 canopy:['WRI · Meta CHMv2','https://registry.opendata.aws/dataforgood-fb-forestsv2/'],
 buildings:['Overture Maps Foundation','https://docs.overturemaps.org/attribution/'],
 osm:['© OpenStreetMap contributors','https://www.openstreetmap.org/copyright'],
 night:['NASA Earth Observatory 2016','https://science.nasa.gov/earth/earth-observatory/earth-at-night/maps/']
}

// Display provider text as text. In particular, never inject a provider's
// attribution as HTML or combine Google's credits with our own overlays.
export class Credits{
 constructor(root){this.root=root}
 update(surface,atmo){
  const photo=surface.kind==='photo',attribution=photo?surface.attribution:''
  const keys=[]
  if(!photo){
   keys.push('mapterhorn')
   if(surface.sources.has('usgs'))keys.push('usgs')
   if(surface.sources.has('nj'))keys.push('nj')
   if(surface.qualityStats?.crowns)keys.push('canopy')
  }
  if(atmo.night.lights.shown)keys.push('night')
  const city=surface.buildings||surface.qualityStats?.bridges||surface.qualityStats?.globeBridges
  if(city||atmo.night.roads.shown)keys.push('buildings')
  if(city||surface.qualityStats?.crowns||atmo.water.shown||atmo.night.lights.shown)keys.push('osm')
  const id=JSON.stringify([photo,attribution,keys])
  if(this.id===id)return
  this.id=id
  const row=document.createElement('div')
  if(photo){
   const mark=document.createElement('span')
   mark.className='mapBrand'
   mark.translate=false
   mark.textContent='Google Maps'
   row.append(mark,document.createTextNode(attribution))
   const overlays=document.createElement('span')
   overlays.className='overlayCredit'
   overlays.textContent='Aircraft and sky by 3DAir'
   row.append(overlays)
  }
  for(const key of keys){
   const [name,url]=sources[key]
   const link=document.createElement('a')
   link.href=url;link.textContent=name;link.target='_blank';link.rel='noopener'
   row.append(link)
  }
  this.root.replaceChildren(row)
 }
}
