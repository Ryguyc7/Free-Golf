import * as THREE from 'three';
import { CLUB_ORDER, CLUBS } from './physics.js';
import { createClubThumbnails } from './club-thumbnails.js';
import {CLUB_VARIANTS} from './club-variants.js';
import {createCompassTargets} from './compass-targets.js';
import './game-ui.css';

export function createGameHud({ onSelectClub, clubUnlocks, clubOrder=CLUB_ORDER, variants:initialVariants={} }) {
  const track = document.getElementById('compass-track');
  const slots = document.getElementById('club-slots');
  const bearing = document.getElementById('compass-bearing');
  const fill = document.getElementById('swing-meter-fill');
  const speedLabel = document.getElementById('club-speed');
  const face = document.getElementById('face-angle');
  const direction = new THREE.Vector3();
  const cameraPosition=new THREE.Vector3();
  const compassTargets=createCompassTargets(track.closest('.compass'));
  const cardinals = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  for (let repeat = 0; repeat < 3; repeat++) {
    for (const label of cardinals) {
      const tick = document.createElement('span');
      tick.textContent = label;
      track.append(tick);
    }
  }
  let ids=clubOrder,variants=initialVariants,buttons=[];
  function refreshClubs({order=ids,variants:nextVariants=variants}={}){
  ids=order;variants=nextVariants;
  const thumbnails = createClubThumbnails({ids,variants});
  slots.replaceChildren();
  const selection = document.createElement('i');
  selection.className='club-selection';selection.setAttribute('aria-hidden','true');
  slots.append(selection);
  buttons = ids.map((id,index) => {
    const profile=CLUBS[id];
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.club=id;
    button.setAttribute('aria-label',`Select ${profile.name}`);
    button.title=`${index+1} · ${profile.name}`;
    button.disabled=!clubUnlocks.has(id);
    if(profile.unlock)button.title+=` · ${profile.tribute} tribute · ${button.disabled?'Locked':'Unlocked'}`;
    const number=document.createElement('span');number.className='club-slot-number';number.textContent=index+1;
    const image=document.createElement('img');image.src=thumbnails[id];image.alt='';image.draggable=false;
    const name=document.createElement('span');name.className='club-slot-name';name.textContent=profile.name;
    if(variants[id]){
      const variant=document.createElement('small');variant.className='club-variant-name';
      variant.textContent=CLUB_VARIANTS[id]?.[variants[id]]?.name??'';name.append(variant);
    }
    if(profile.unlock){
      name.classList.add('club-slot-bonus');
      const badge=document.createElement('small');badge.className='club-unlock-badge';badge.textContent=button.disabled?'Locked':'Unlocked';
      name.append(badge);
    }
    button.append(number,image,name);
    button.addEventListener('click', () => onSelectClub(id));
    slots.append(button);
    return button;
  });
  }
  refreshClubs();
  return {
    refreshClubs,
    setClub(id) {
      const selected = ids.indexOf(id);
      if(selected<0)return;
      slots.style.setProperty('--selected-slot',selected);
      buttons.forEach((button, index) => {
        button.classList.toggle('selected', index === selected);
        button.setAttribute('aria-pressed', String(index === selected));
      });
    },
    update({ camera, clubMotion, ball, hole }) {
      camera.getWorldDirection(direction);
      const degrees = (Math.atan2(direction.x, -direction.z) * 180 / Math.PI + 360) % 360;
      track.style.transform = `translateX(${120 - 384 - 24 - degrees / 45 * 48}px)`;
      bearing.textContent = `${Math.round(degrees) % 360}°`;
      camera.getWorldPosition(cameraPosition);
      compassTargets.update({origin:cameraPosition,heading:degrees,ball,hole});
      const speed = Math.hypot(clubMotion.velocity.x, clubMotion.velocity.y, clubMotion.velocity.z);
      fill.style.width = `${Math.min(100, speed / 14 * 100)}%`;
      speedLabel.textContent = speed.toFixed(1);
      face.hidden = face.textContent === 'Square';
    },
  };
}
