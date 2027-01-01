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

// Credit the surveyed ground and overlays currently in view.
export class Credits{
 constructor(root){this.root=root}
 update(surface,atmo){
  const keys=['mapterhorn']
  for(const key of ['usgs','nj','geosampa','rio'])if(surface.sources.has(key))keys.push(key)
  if(surface.qualityStats?.crowns)keys.push('canopy')
  if(atmo.night.lights.shown)keys.push('night')
  const city=surface.buildings||surface.qualityStats?.bridges||surface.qualityStats?.globeBridges
  if(city||atmo.night.roads.shown)keys.push('buildings')
  if(city||surface.qualityStats?.crowns||atmo.water.shown||atmo.night.lights.shown)keys.push('osm')
  const id=keys.join(',')
  if(this.id===id)return
  this.id=id
  const row=document.createElement('div')
  row.className='open-credits'
  for(const key of keys)row.append(sourceLink(key))
  this.root.replaceChildren(row)
 }
}
