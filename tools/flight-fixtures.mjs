// Synthetic New York placements for map and nearby-aircraft checks.
// Identifiers correspond to the project's public replay and tail records.
// The coordinates, times and traffic relationships are test inputs only.
export function trafficFixture(){
 const now=Date.now()
 const planes=[
  ['AA9A30','RPA3620','N782YX','E170',40.76,-73.98,7700],
  ['A9178D','UAL441','N685UA','B763',40.766,-73.978,7350],
  ['A1C7E4','UAL1558','N2136U','B77W',40.59,-74.12,5400],
  ['ADDA23','DAL1226','N992AT','B712',40.82,-73.62,3500],
  ['A69F88','DAL2702','N526DE','A21N',40.46,-73.73,6200],
  ['AC159A','RPA5753','N878RW','E170',40.95,-74.18,7000],
  ['A97310','JBU1245','N708JB','A320',40.73,-73.49,4800]
 ]
 return {now,flights:planes.map(([id,call,reg,type,lat,lon,geo])=>({
  id,call,reg,type,lat,lon,geo,baro:geo-75,at:now-400,category:'A3',
  track:24,heading:24,gs:220,rate:0,turn:0,roll:0,undulation:-33
 }))}
}
