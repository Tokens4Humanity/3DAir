const sources={
 mapterhorn:['Mapterhorn & sources','https://mapterhorn.com/attribution/'],
 rio:['IPP · PCRJ 2024 · CC BY 4.0','https://pgeo3.rio.rj.gov.br/arcgis/rest/services/Imagens/Mosaico_2024/ImageServer/info/iteminfo'],
 geosampa:['PMSP · GeoSampa 2020 · CC BY-SA 4.0','https://prefeitura.sp.gov.br/web/licenciamento/w/licen%C3%A7a-para-uso-de-dados-do-geosampa'],
 usgs:['USGS · USDA NAIP','https://www.usgs.gov/programs/national-geospatial-program/national-map'],
 nj:['NJ Office of GIS 2020 · adapted by 3DAir','https://nj.gov/njgin/edata/imagery/'],
 canopy:['WRI · Meta CHMv2','https://registry.opendata.aws/dataforgood-fb-forestsv2/'],
 buildings:['Overture Maps Foundation','https://docs.overturemaps.org/attribution/'],
 osm:['© OpenStreetMap contributors','https://www.openstreetmap.org/copyright'],
 night:['NASA Earth Observatory 2016','https://science.nasa.gov/earth/earth-observatory/earth-at-night/maps/']
}

function sourceLink(key,name=sources[key][0]){
 const link=document.createElement('a')
 link.href=sources[key][1];link.textContent=name;link.target='_blank';link.rel='noopener'
 return link
}

export function mapCredits(root){
 let previous
 return visible=>{
  const labels={mapterhorn:'Mapterhorn & sources',usgs:'USGS · USDA',geosampa:'PMSP · GeoSampa · CC BY-SA 4.0',rio:'IPP · PCRJ 2024 · CC BY 4.0',nj:'NJ Office of GIS'}
  const keys=Object.keys(labels).filter(k=>visible.has(k))
  if(!keys.length||previous===keys.join())return
  previous=keys.join()
  root.replaceChildren()
  for(const key of keys){
   if(root.childNodes.length)root.append(' · ')
   root.append(sourceLink(key,labels[key]))
  }
 }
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
   for(const key of ['usgs','nj','geosampa','rio'])if(surface.sources.has(key))keys.push(key)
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
  for(const key of keys)row.append(sourceLink(key))
  this.root.replaceChildren(row)
 }
}
