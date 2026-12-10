export function moveInClubhouse(position,yaw,keys,dt){
  const forward=Number(keys.has('KeyW'))-Number(keys.has('KeyS')),right=Number(keys.has('KeyD'))-Number(keys.has('KeyA'));
  const length=Math.hypot(forward,right);if(!length)return false;
  const speed=(keys.has('ShiftLeft')||keys.has('ShiftRight')?4.5:2.8)*Math.min(.05,dt)/length;
  const x=position.x+(-Math.sin(yaw)*forward+Math.cos(yaw)*right)*speed;
  const z=position.z+(-Math.cos(yaw)*forward-Math.sin(yaw)*right)*speed;
  if(Math.hypot(x,z)>10.8)return false;
  // Keep the golfer and the wooden board solid while moving around the clearing.
  if(Math.hypot(x-3,z+1.5)<1.0||x> -6.9&&x< -.5&&z> -3.9&&z< -3.15)return false;
  position.x=x;position.z=z;return true;
}
