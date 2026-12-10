const wrapDegrees=angle=>((angle+180)%360+360)%360-180;

// Use the compass's existing 48-pixel spacing per 45 degrees. Targets behind
// the visible strip stay at its edge and point toward the shortest turn.
export function compassTargetPosition(origin,target,heading){
  if(!origin||!target||![origin.x,origin.z,target.x,target.z,heading].every(Number.isFinite))return null;
  const dx=target.x-origin.x,dz=target.z-origin.z;
  if(Math.hypot(dx,dz)<.05)return null;
  const bearing=Math.atan2(dx,-dz)*180/Math.PI,angle=wrapDegrees(bearing-heading);
  const offset=angle/45*48,limit=104;
  return {x:120+Math.max(-limit,Math.min(limit,offset)),edge:offset< -limit?'left':offset>limit?'right':'',angle};
}

export function createCompassTargets(parent){
  const layer=document.createElement('div');layer.className='compass-targets';
  const markers={};
  for(const [id,label] of [['ball','Your ball'],['hole','Current hole']]){
    const marker=document.createElement('span');marker.className=`compass-target compass-target-${id}`;
    marker.setAttribute('role','img');marker.setAttribute('aria-label',label);marker.title=label;marker.hidden=true;
    const symbol=document.createElement('i');symbol.className='compass-target-symbol';symbol.setAttribute('aria-hidden','true');
    const arrow=document.createElement('i');arrow.className='compass-target-arrow';arrow.setAttribute('aria-hidden','true');
    marker.append(symbol,arrow);layer.append(marker);markers[id]=marker;
  }
  parent.append(layer);
  return {element:layer,update({origin,heading,ball,hole}){
    for(const [id,target] of [['ball',ball&&!ball.inCup&&!ball.inWater?ball:null],['hole',hole]]){
      const marker=markers[id],position=compassTargetPosition(origin,target,heading);
      marker.hidden=!position;if(!position)continue;
      marker.style.transform=`translateX(${position.x}px)`;marker.dataset.edge=position.edge;
    }
  }};
}
