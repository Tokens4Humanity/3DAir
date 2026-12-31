// Wraps share an existing airframe and its motion rig. Each kit is attached
// only to the airframe types it was designed for, never to a similar type.
const sources={
 A20N:'a20n-avianca',A321:'a321-delta',A21N:'a21n-american',B738:'b738-delta',
 B38M:'b38m-united',B748:'b748f-nca-rb',B788:'b788-zipair',B789:'b789-current-united',E295:'e295-porter'
}
export const wraps=[]
function add(scheme,types,operators,opts={}){
 for(const type of types.split(' '))for(const op of operators.split(' ')){
  const id=type.toLowerCase()+'-'+op.toLowerCase()+'-paint'
  const source=opts[type]??sources[type]
  wraps.push({id,type,op,source,scheme})
 }
}
add('latam','A320 A321 A20N A21N B789','TAM LAN',{A21N:'a21n-delta'})
add('gol','B737 B738 B38M','GLO')
add('azul','A20N A21N E295','AZU')
add('airasia','A320 A20N A21N','AXM')
add('airasia','A320','AWQ')
add('jetstar','A320 A321 A20N A21N B788','JST')
add('jetstarJapan','A320 A21N','JJP')
add('virgin','B738 B38M','VOZ')
add('indigo','A320 A20N A21N','IGO')
add('peach','A320 A20N A21N','APJ')
add('solaseed','B738','SNJ')
add('cargolux','B748','CLX')
add('ups','B748','UPS')
add('malaysia','B738','MAS')
add('jair','E170 E190','JAL')
add('scoot','A320 A20N A21N','TGW')
add('eurowings','A320 A20N A21N A321','EWG')
add('transavia','A20N A21N','TRA')
add('tui','B38M B738 B788 B789','TOM')
add('tui','B38M','TFL JAF TUI')
add('allegiant','B38M','AAY')
const byPair=new Map(wraps.map(v=>[v.type+'/'+v.op,v]))
export function findWrap(type,brand,hd,lib){
 const spec=byPair.get(type+'/'+brand)
 if(!spec)return null
 const {id,op,source,scheme}=spec
 const detail=hd?.aircraft?.[source]
 const key=detail?.af||type.toLowerCase()
 if(source?detail?.type!==type:!lib?.aircraft?.[key])return null
 return {id,key,wrap:scheme,paint:op,detail,source,approx:false,finish:'Illustrated paint',verified:false}
}
