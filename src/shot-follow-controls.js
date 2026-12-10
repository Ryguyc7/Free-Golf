const followKeys=new Set(['KeyW','KeyA','KeyS','KeyD','Space']);

export function startShotFollow({follow,ball,keys,locomotion,movement}){
  follow.start(ball);
  // Held run-up input is not a new request to leave the follow view.
  for(const code of followKeys)keys.delete(code);
  movement.set(0,0,0);locomotion.stop();
}

export function handleShotFollowKey(event,{follow,keys,locomotion,clubMotion}){
  if(!follow.active||!followKeys.has(event.code))return null;
  event.preventDefault();
  if(event.code!=='Space'||event.repeat)return 'consume';
  clubMotion.returnHome();locomotion.reset();follow.beginReturn();keys.delete('Space');
  return 'consume';
}
