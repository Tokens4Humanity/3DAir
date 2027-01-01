import {houseId,houseLayout} from './house-layout.js'
import {requestType} from './model-options.js'
import {deltaOperator} from './catalog.js'

// Link to the selected type and finish without instantiating an aircraft.
export function mapStudioURL(id,reg,details){
 if(!id.key)return '/fleet.html'
 const house=!id.paint&&!!houseLayout(id)
 return studioURL(id,reg,{house,painted:house||!!id.paint},details)||'/fleet.html'
}

// Reuse the selected assembly. An unpainted HD type still references its
// geometry source, but the library must not switch on the donor's markings.
export function studioURL(id,reg,air,details){
 let key
 if(air.house)key=houseId(id)
 else if(id.wrap)key=id.id
 else if(id.detail)key=Object.keys(details.aircraft).find(k=>details.aircraft[k].path===id.detail.path)
 else if(id.key)key=id.key+(id.paint?'/'+id.paint:'')
 if(!key)return null
 const q=new URLSearchParams({model:key})
 const operator=deltaOperator(id)
 if(operator)q.set('operator',operator)
 if(!air.painted)q.set('base','1')
 if(id.approx||id.recovered)q.set('for',requestType(id.type))
 if(!id.approx&&/^[A-Z0-9-]{2,9}$/.test(reg||''))q.set('reg',reg)
 else q.set('reg','')
 if(air.rig?.state?.gear>.5)q.set('gear','1')
 if(air.rig?.state?.flaps>0)q.set('flaps',String(+air.rig.state.flaps.toFixed(3)))
 return '/fleet.html?'+q
}
