// The aircraft follows vertical mouse movement: dragging up shows its underside.
// Keep the original one-finger orbit and pinch direction on touch screens.
export function orbitDelta(dx,dy,kind='mouse'){
 return [kind==='touch'?-dx:dx,dy]
}

export function arrowDelta(key){
 return ({arrowleft:[-1,0],arrowright:[1,0],arrowup:[0,-1],arrowdown:[0,1]})[key.toLowerCase()]
}
