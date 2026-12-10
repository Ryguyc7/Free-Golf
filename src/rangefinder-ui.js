import { ballMarkerPosition } from './ball-marker.js';

export function holeRangeDistance(origin,hole){return Math.hypot(hole.x-origin.x,hole.z-origin.z);}

export function createRangefinderHud(parent,cups,onZoom){
  const panel=document.createElement('section');panel.id='rangefinder-hud';panel.hidden=true;panel.setAttribute('aria-label','Drone rangefinder');
  panel.innerHTML='<div class="drone-caption">DRONE VIEW <span>FROM YOUR STANDING POSITION</span></div><div class="drone-reticle" aria-hidden="true"></div><div class="drone-controls">WASD fly · Q / E height · Scroll zoom · V return</div><div class="drone-zoom"><button type="button" aria-label="Zoom drone out">−</button><output aria-label="Drone magnification">1.0×</output><button type="button" aria-label="Zoom drone in">+</button></div>';
  const [out,inside]=panel.querySelectorAll('button');out.addEventListener('click',()=>onZoom(120));inside.addEventListener('click',()=>onZoom(-120));
  const magnification=panel.querySelector('output');
  const markers=cups.map(cup=>{
    const element=document.createElement('div');element.className='ball-marker hole-range-marker';element.hidden=true;
    const label=document.createElement('span');label.className='ball-marker-distance';
    const hole=document.createElement('span');hole.className='hole-range-number';hole.textContent=`H${cup.id}`;
    const distanceLabel=document.createElement('span');distanceLabel.className='hole-range-distance';label.append(hole,distanceLabel);
    const pointer=document.createElement('i');pointer.className='ball-marker-pointer';pointer.setAttribute('aria-hidden','true');
    element.append(label,pointer);panel.append(element);return {cup,element,distanceLabel};
  });parent.append(panel);
  return {update({rangefinder,camera,visible,width,height,targetId}){
    panel.hidden=!visible;document.body.classList.toggle('rangefinder-open',visible);
    const toggle=document.getElementById('rangefinder-toggle');toggle.setAttribute('aria-pressed',String(visible));
    toggle.querySelector('span').textContent=visible?'RETURN':'RANGE';
    if(!visible)return;
    magnification.textContent=`${rangefinder.zoom.toFixed(1)}×`;
    for(const {cup,element,distanceLabel} of markers){
      const position=ballMarkerPosition(camera,{x:cup.x,y:(cup.y??0)+(cup.poleHeight??2.8)+.2,z:cup.z},width,height);
      element.hidden=!position;if(!position)continue;
      const distance=holeRangeDistance(rangefinder.origin,cup),text=`${distance.toFixed(1)} m`;
      if(distanceLabel.textContent!==text)distanceLabel.textContent=text;
      element.setAttribute('aria-label',`Hole ${cup.id}, ${distance.toFixed(1)} metres from standing position`);
      element.classList.toggle('range-target',cup.id===targetId);
      element.style.transform=`translate3d(${position.x}px,${position.y}px,0) translate(-50%,-100%)`;
    }
  }};
}
