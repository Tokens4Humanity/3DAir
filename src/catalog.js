import {findWrap} from './wrap-index.js'
import {profiles} from './profiles.js'
import {general} from './general.js'
export const fleet={
 A318:['a318','Airbus A318'],A319:['a319','Airbus A319'],A320:['a320','Airbus A320-200'],A321:['a321','Airbus A321-200'],
 A332:['a332','Airbus A330-200'],A333:['a333','Airbus A330-300'],A343:['a343','Airbus A340-300'],A346:['a346','Airbus A340-600'],A359:['a359','Airbus A350-900'],A388:['a380','Airbus A380-800'],
 B736:['b736','Boeing 737-600'],B737:['b737','Boeing 737-700'],B738:['b738','Boeing 737-800'],B739:['b739','Boeing 737-900'],
 B744:['b744','Boeing 747-400'],B748:['b748','Boeing 747-8'],B752:['b752','Boeing 757-200'],B753:['b753','Boeing 757-300'],
 B762:['b762','Boeing 767-200'],B763:['b763','Boeing 767-300'],B764:['b764','Boeing 767-400ER'],B772:['b772','Boeing 777-200'],B773:['b773','Boeing 777-300'],B788:['b788','Boeing 787-8'],B789:['b789','Boeing 787-9'],
 BCS1:['cs100','Airbus A220-100'],BCS3:['cs300','Airbus A220-300'],E170:['e170','Embraer 170'],E190:['e190','Embraer 190'],CRJ7:['crj700','CRJ700'],CRJ9:['crj900','CRJ900'],
 AT45:['atr42','ATR 42-500'],C550:['citation','Citation II'],EC35:['heli','Eurocopter EC135'],A3ST:['beluga','Airbus Beluga'],A225:['an225','Antonov An-225'],
 B461:['bae146','BAe 146-100'],PA28:['pa28','Piper PA-28'],ASK2:['ask21','ASK 21']
}
Object.assign(fleet,{
 A19N:['a19n','Airbus A319neo'],A20N:['a20n','Airbus A320neo'],A21N:['a21n','Airbus A321neo'],
 B37M:['b37m','Boeing 737 MAX 7'],B38M:['b38m','Boeing 737 MAX 8'],B39M:['b39m','Boeing 737 MAX 9'],B3XM:['b3xm','Boeing 737 MAX 10'],
 E75S:['e175','Embraer 175'],E195:['e195','Embraer 195'],C172:['c172','Cessna 172']
})
Object.assign(fleet,general,profiles)
// Retained with its original eight liveries to review the 2020 FR24 source.
export const alternateExteriors={b772:'Boeing 777-200 · original conversion',q400:'Dash 8-400 · original conversion'}
const related={
 DH8A:['DH8B','De Havilland Dash 8-100'],
 A338:['A332','Airbus A330-800'],A339:['A333','Airbus A330-900'],A35K:['A359','Airbus A350-1000'],
 AT76:['AT75','ATR 72-600'],AT72:['AT75','ATR 72-200'],B78X:['B789','Boeing 787-10'],
 B733:['B737','Boeing 737-300'],B734:['B738','Boeing 737-400'],B735:['B736','Boeing 737-500'],E75L:['E75S','Embraer 175 long wing'],E175:['E75S','Embraer 175'],E290:['E190','Embraer 190-E2'],E295:['E195','Embraer 195-E2'],
 CRJX:['CRJ9','CRJ1000'],AT46:['AT45','ATR 42-600'],B462:['B461','BAe 146-200'],B463:['B461','BAe 146-300'],RJ85:['B461','Avro RJ85'],RJ1H:['B461','Avro RJ100'],P28R:['P28A','Piper Arrow'],P28B:['P28A','Piper Cherokee 235'],
 E45X:['E145','Embraer ERJ 145XR'],E135:['E145','Embraer ERJ 135'],E35L:['E145','Embraer Legacy 600'],
 SR20:['SR22','Cirrus SR20'],S22T:['SR22','Cirrus SR22T'],M20P:['M20T','Mooney M20'],
 C82S:['C182','Cessna T182'],C82T:['C182','Cessna TR182'],C82R:['C182','Cessna R182'],P210:['C210','Cessna P210'],
 C25A:['C25B','Citation CJ2'],C25C:['C25B','Citation CJ4'],C525:['C25B','CitationJet'],C560:['C550','Citation V'],
 GL5T:['GLEX','Bombardier Global 5000'],GL6T:['GLEX','Bombardier Global 6500'],GL5R:['GLEX','Bombardier Global 5500']
}
export const airlines={DAL:'Delta Air Lines',AAL:'American Airlines',UAL:'United Airlines',ACA:'Air Canada',SWA:'Southwest Airlines',ASA:'Alaska Airlines',FFT:'Frontier Airlines',JBU:'JetBlue',AAY:'Allegiant Air',NKS:'Spirit Airlines',HAL:'Hawaiian Airlines',SKW:'SkyWest',EDV:'Endeavor Air',RPA:'Republic Airways',ENY:'Envoy Air',JIA:'PSA Airlines',QXE:'Horizon Air',ASH:'Mesa Airlines',BAW:'British Airways',DLH:'Lufthansa',EZY:'easyJet',EZS:'easyJet Switzerland',EJU:'easyJet Europe',SWR:'Swiss',RYR:'Ryanair',WZZ:'Wizz Air',AUA:'Austrian Airlines',EWG:'Eurowings',KLM:'KLM',AFR:'Air France',VLG:'Vueling',SAS:'SAS',THY:'Turkish Airlines',QTR:'Qatar Airways',UAE:'Emirates',ETD:'Etihad',SIA:'Singapore Airlines',QFA:'Qantas',CPA:'Cathay Pacific',ANA:'All Nippon Airways',JAL:'Japan Airlines',KAL:'Korean Air',FIN:'Finnair',TAP:'TAP Air Portugal',IBE:'Iberia',EIN:'Aer Lingus',VIR:'Virgin Atlantic',ANZ:'Air New Zealand',AZU:'Azul',TAM:'LATAM Brasil',LAN:'LATAM Chile',GLO:'GOL',LOT:'LOT Polish Airlines',SVA:'Saudia',VIV:'Viva',VOI:'Volaris',AEE:'Aegean Airlines',FDX:'FedEx',UPS:'UPS Airlines',JZA:'Jazz Aviation',WJA:'WestJet',JST:'Jetstar',BTI:'airBaltic',AVA:'Avianca',AMX:'Aeroméxico',ITA:'ITA Airways',AIC:'Air India',ETH:'Ethiopian Airlines',CES:'China Eastern',CSN:'China Southern',CCA:'Air China',MAS:'Malaysia Airlines',GIA:'Garuda Indonesia',KLC:'KLM Cityhopper',CMP:'Copa Airlines',ICE:'Icelandair',RJA:'Royal Jordanian',AEA:'Air Europa',LNI:'Lion Air',CEB:'Cebu Pacific Air',TLM:'Thai Lion Air',CFG:'Condor',ITY:'ITA Airways'}
Object.assign(airlines,{AAR:'Asiana Airlines',ABX:'ABX Air',AIH:'AirZeta',APZ:'Air Premia',ATN:'Air Transport International',CAL:'China Airlines',CAO:'Air China Cargo',ELY:'El Al',EVA:'EVA Air',FBU:'French bee',FJI:'Fiji Airways',FLE:'Flair Airlines',HVN:'Vietnam Airlines',MXY:'Breeze Airways',NCA:'Nippon Cargo Airlines',PAL:'Philippine Airlines',POE:'Porter Airlines',ROU:'Air Canada Rouge',SCX:'Sun Country',SJX:'Starlux Airlines',TZP:'ZIPAIR',VXP:'Avelo Airlines'})
Object.assign(airlines,{WIF:'Widerøe',FXI:'Air Iceland',AIE:'Air Inuit',GRL:'Air Greenland',TOK:'PNG Air',BBC:'Biman Bangladesh Airlines',LGL:'Luxair',QLK:'QantasLink',SAT:'SATA Air Açores',BEL:'Brussels Airlines',BEE:'Flybe',ELO:'EuroLOT',BER:'Air Berlin'})
Object.assign(airlines,{EJA:'NetJets',NJE:'NetJets Europe',NJU:'NetJets UK',LXJ:'Flexjet',FJO:'Flexjet Europe',FLJ:'Flexjet UK',VJA:'Vista America',VJT:'VistaJet',VJS:'VistaJet',JXA:'Jet Access',PDT:'Piedmont Airlines',GJS:'GoJet Airlines',UCA:'CommuteAir',JSX:'JSX',AWI:'Air Wisconsin'})
// An operator can fly in several marketing schemes. Restrict mappings to
// documented single-brand fleets. Do not assign RPA or SKW by prefix.
Object.assign(airlines,{VOZ:'Virgin Australia',GEC:'Lufthansa Cargo',BOX:'AeroLogic',LCO:'LATAM Cargo Chile',KQA:'Kenya Airways',MSR:'Egyptair',TUA:'Turkmenistan Airlines',DTA:'TAAG Angola Airlines',PIA:'Pakistan International Airlines',KAC:'Kuwait Airways',AFL:'Aeroflot',REU:'Air Austral',SAA:'South African Airways',THA:'Thai Airways',LOG:'Loganair',KBA:'Kenn Borek Air',GLR:'Central Mountain Air',COA:'Continental Airlines',SKY:'Skymark Airlines',MAS:'Malaysia Airlines'})
Object.assign(airlines,{WMT:'Wizz Air Malta',WUK:'Wizz Air UK',RUK:'Ryanair UK',SKY:'Skymark Airlines',IGO:'IndiGo',EXS:'Jet2',ARG:'Aerolíneas Argentinas',AXM:'AirAsia',AWQ:'Indonesia AirAsia',JJP:'Jetstar Japan',APJ:'Peach Aviation',SNJ:'Solaseed Air',EIN:'Aer Lingus',NAX:'Norwegian Air Shuttle',TRA:'Transavia',ALK:'SriLankan Airlines',AAW:'Afriqiyah Airways',ACI:'Aircalin',DAH:'Air Algérie',EDW:'Edelweiss Air',FWI:'Air Caraïbes',CHH:'Hainan Airlines',CRL:'Corsair',CSC:'Sichuan Airlines',GFA:'Gulf Air',MEA:'Middle East Airlines',OMA:'Oman Air',TSC:'Air Transat',XAX:'AirAsia X',RAM:'Royal Air Maroc',RBA:'Royal Brunei Airlines',TFL:'TUI fly Netherlands',TUI:'TUIfly',KZR:'Air Astana',DLA:'Air Dolomiti',PLM:'Wamos Air',TVS:'Smartwings',CRK:'Hong Kong Airlines',TAR:'Tunisair',SEY:'Air Seychelles',JAF:'TUI fly Belgium',TOM:'TUI Airways',HOP:'Air France Hop',TGW:'Scoot'})
Object.assign(airlines,{CLX:'Cargolux'})
const a320Family=['A319','A320','A321','A20N','A21N']
const affiliates={
 WUK:{types:a320Family,brand:'WZZ',label:'Wizz Air'},
 WMT:{types:a320Family,brand:'WZZ',label:'Wizz Air'},
 EJU:{types:a320Family,brand:'EZY',label:'easyJet'},
 EZS:{types:a320Family,brand:'EZY',label:'easyJet'},
 RUK:{types:['B738','B38M'],brand:'RYR',label:'Ryanair'},
 EDV:{types:['CRJ9','CRJ7'],brand:'DAL',label:'Delta Connection'},
 JIA:{types:['CRJ9','CRJ7'],brand:'AAL',label:'American Eagle'},
 ENY:{types:['E170','E75S','E75L'],brand:'AAL',label:'American Eagle'},
 PDT:{types:['E145'],brand:'AAL',label:'American Eagle'},
 QXE:{types:['E75L','E75S'],brand:'ASA',label:'Alaska Airlines'},
 JZA:{types:['CRJ9','E75S','E75L','DH8D'],brand:'ACA',label:'Air Canada Express'},
 GJS:{types:['CRJ7'],brand:'UAL',label:'United Express'}
}
export const typeInfo=(type)=>{
 if(type==='CRJ2')return {key:'crj200',name:'CRJ200',approx:false}
 if(Object.hasOwn(fleet,type))return {key:fleet[type][0],name:fleet[type][1],approx:false}
 if(Object.hasOwn(related,type)){const [base,name]=related[type];return {key:fleet[base][0],name,approx:true,base:fleet[base][1],baseType:base}}
 return {name:type||'Unknown type',key:null,approx:false}
}
// The same operator selection is used by Aircraft Lab and satellite map links.
export function deltaOperator(id){
 if(id.approx||id.recovered||id.brand!=='DAL'||id.paint!=='DAL')return ''
 const code=id.operating||((id.verified||id.viaPartner)?id.op:'')
 const fits=code==='SKW'||(id.key==='crj900'?code==='EDV':code==='RPA')
 return fits&&['e170','e175','e75l','crj900'].includes(id.key)?code:''
}
// Operator and paint are separate. A registration-specific match always wins.
export function identity(f,library){
 const tail=library.tails?.[f.reg]
 const stated=f.call?.match(/^[A-Z]{3}(?=[0-9])/)?.[0]||''
 // A reassigned registration, wet lease, or out-of-service transponder can
 // invalidate an earlier observation. Corrections require a full triple match.
 const applies=tail&&(!tail.id||tail.id===f.id)&&(!tail.operatedBy||tail.operatedBy===stated)
 const correction=applies&&tail.id&&tail.operatedBy&&tail.corrects?.includes(f.type)
 const specific=applies&&(correction||!tail.type||!f.type||f.type===tail.type)?tail:null
 const type=specific?.type||f.type
 const model=typeInfo(type)
 const op=specific?.operator||stated
 const affiliate=Object.hasOwn(affiliates,op)&&affiliates[op].types.includes(type)?affiliates[op]:null
 const brand=specific?.paint||affiliate?.brand||op
 const observed=specific?.operatedBy&&specific.operatedBy!==brand&&({AAL:'American Eagle',DAL:'Delta Connection',UAL:'United Express',ASA:'Alaska Airlines'})[brand]
 const label=observed||affiliate?.label
 const airline=label&&!airlines[op]?.startsWith(label)?label+' · '+(airlines[op]||op):airlines[op]||op||''
 const baseInfo={...model,type,airline,op,brand,viaPartner:!!affiliate,observation:specific?.checked,corrected:!!correction}
 const hd=library.detail
 const hdKey=specific?.asset??hd?.types?.[type]?.[brand]
 const enhanced=hdKey&&hd?.aircraft?.[hdKey]
 const calibrated=type==='A320'&&brand==='DAL'&&!specific?.asset
 if(enhanced&&!calibrated&&enhanced.type===type){
  return {...baseInfo,key:enhanced.af,detail:enhanced,approx:false,paint:enhanced.op,verified:!!(specific?.asset||specific?.paint)}
 }
 const custom=!specific?.asset&&findWrap(type,brand,hd,library)
 if(custom)return {...baseInfo,...custom}
 const unpainted={A339:'a339-tap-portugal',A35K:'a35k-philippine-airlines',B78X:'b78x-klm',B77W:'b77w-united',E75L:'e75l-united',E295:'e295-porter',CRJ2:'crj200-united'}
 const base=type==='B77W'&&library.paint?.[model.key]?.[brand]?null:hd?.aircraft[unpainted[type]]
 if(base)return {...baseInfo,key:base.af,detail:base,approx:false,paint:null,verified:false}
 const profile=library.aircraft?.[model.key]?.profiles
 if(profile){
  const coat=(!model.approx&&profile[brand])||null
  return {...baseInfo,profile:true,coat,paint:coat?brand:null,verified:false}
 }
 const ambiguous=type==='B77L'&&brand==='UAE'&&!/^A6-EF[A-Z]$/.test(f.reg)||['SKW','RPA','ASH'].includes(op)&&!specific
 const swatch=library.paint[model.key]?.[brand]
 const seriesOK=!swatch?.series||({DH8A:'100',DH8B:'200',DH8C:'300',DH8D:'400'})[type]===swatch.series||(brand==='WIF'&&type==='DH8A')
 const paint=!ambiguous&&seriesOK&&swatch&&!swatch.displayOnly?brand:null
 const scheme=library.paint[model.key]?.[paint]
 const engine=scheme?.engine
 const adapted=['b37m','b38m'].includes(model.key)
 const finish=scheme?.historical?'Historic paint':scheme?.retarget?'Adapted paint':null
 return {...baseInfo,engine,adapted,finish,paint,verified:!!specific?.paint}
}
export const displayCall=f=>f.call||f.reg||f.id

// IATA flight numbers are a search aid. They can differ from operational callsigns.
export function flightTerm(input,codes,{link=false}={}){
 const term=input.replace(/\s+/g,'').trim().toUpperCase()
 // Shared Air views store a transponder address. Some valid addresses
 // also resemble airline numbers (AA477B, AC159A). Don't expand them.
 if(link&&/^~?[A-F0-9]{6}$/.test(term))return term
 if(!/^[A-Z0-9]{2}[0-9]{1,4}[A-Z]?$/.test(term))return term
 const pairs=Object.entries(codes).filter(([,iata])=>iata===term.slice(0,2))
 if(pairs.length!==1)return term
 return pairs[0][0]+term.slice(2).replace(/^0+(?=\d)/,'')
}
export function displayedFlight(call,codes){
 const prefix=codes[call?.slice(0,3)]
 return prefix&&/^[A-Z]{3}\d{1,4}$/.test(call)?prefix+call.slice(3):''
}
export function matchesMetadata(f,p){
 return !!(p?.type&&p.reg&&f.reg&&p.reg===f.reg&&p.type===f.type)
}
