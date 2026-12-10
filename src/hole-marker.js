import {ballMarkerPosition} from './ball-marker.js';

export function createHoleMarker(parent){
  const element=document.createElement('div');element.className='ball-marker current-hole-marker';element.hidden=true;
  const label=document.createElement('span');label.className='ball-marker-distance';
  const pointer=document.createElement('i');pointer.className='ball-marker-pointer';pointer.setAttribute('aria-hidden','true');
  element.append(label,pointer);parent.append(element);
  const target={x:0,y:0,z:0};
  return {element,update({camera,cup,origin,visible,width,height}){
    let position=null;
    if(visible&&cup&&origin){
      target.x=cup.x;target.z=cup.z;
      target.y=(cup.y??0)+(cup.flagRemoved ? .08 : (cup.poleHeight??2.8)+.2);
      position=ballMarkerPosition(camera,target,width,height);
    }
    element.hidden=!position;if(!position)return;
    const distance=Math.hypot(cup.x-origin.x,cup.z-origin.z),text=`${distance.toFixed(1)} m`;
    if(label.textContent!==text)label.textContent=text;
    element.setAttribute('aria-label',`Current hole ${cup.id}, ${distance.toFixed(1)} metres away`);
    element.style.transform=`translate3d(${position.x}px,${position.y}px,0) translate(-50%,-100%)`;
  },destroy(){element.remove();}};
}
