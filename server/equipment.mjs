// Both servers apply the same identity checks. An unrelated reported type
// must never be replaced by a guess from an older registry snapshot.
const siblings=[['A319','A19N'],['A320','A20N'],['A321','A21N'],['B737','B37M','B738','B38M','B739','B39M','B3XM'],['B772','B77L'],['B773','B77W'],['A332','A333','A339'],['B762','B763','B764'],['B788','B789','B78X'],['BCS1','BCS3']]
export function correctedType(f,reg,type){
 if(f.reg!==reg)return f
 if(!type||f.type===type||f.type&&!siblings.some(set=>set.includes(f.type)&&set.includes(type)))return f
 return {...f,reportedType:f.type,type}
}

export function brazilian(f){
 return /^E[4-7][A-F0-9]{4}$/.test(f.id)&&/^P[PRSTU]-[A-Z]{3}$/.test(f.reg)&&!!f.type
}
export function equipment(f,row,asOf){
 if(!brazilian(f))return null
 if(!row||row[0]!==f.type)return null
 const [code,manufacturer,model,year]=row
 return {reg:f.reg,manufacturer,model,year,code,asOf,agency:'ANAC'}
}
