// Call during the next-hole key or menu click, before its user activation
// expires. Keeping this same attached canvas preserves an existing lock.
export function prepareWorldFocus(canvas,doc=canvas.ownerDocument){
  canvas.focus({preventScroll:true});
  if(doc.pointerLockElement===canvas)return Promise.resolve(true);
  if(typeof canvas.requestPointerLock!=='function')return Promise.resolve(false);
  try{return Promise.resolve(canvas.requestPointerLock()).then(()=>doc.pointerLockElement===canvas,()=>false);}
  catch{return Promise.resolve(false);}
}
