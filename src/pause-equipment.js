import {pauseEquipmentSnapshot} from './pause-equipment-data.js';
import {createClubThumbnails} from './club-thumbnails.js';
import {powerUpIcon} from './power-up-icons.js';
import {createBallThumbnail} from './ball-thumbnail.js';
import './pause-equipment.css';

export function createPauseEquipment({root,getState}){
  const panel=document.createElement('aside');panel.className='pause-equipment';panel.setAttribute('aria-label','Your equipment');
  const tip=document.createElement('div');tip.id='pause-equipment-details';tip.className='pause-equipment-details';tip.setAttribute('role','tooltip');tip.hidden=true;
  root.classList.add('has-equipment');root.prepend(panel);root.append(tip);
  function hideDetails(){tip.hidden=true;}
  function paragraph(text,className=''){const p=document.createElement('p');p.className=className;p.textContent=text;return p;}
  function showDetails(button,item,power=false){
    tip.replaceChildren();
    const title=document.createElement('strong');title.textContent=item.title??item.name;tip.append(title);
    if(power){
      tip.append(paragraph(item.benefit,'pause-equipment-benefit'),paragraph(item.drawback),paragraph(`Lasts ${item.duration}s. ${item.status}.`,'pause-equipment-tip'));
    }else{
      if(item.traits.length)tip.append(paragraph(item.traits.join(' · '),'pause-equipment-benefit'));
      tip.append(paragraph(item.summary),paragraph(item.tip,'pause-equipment-tip'));
    }
    const rect=button.getBoundingClientRect(),leftSpace=rect.left-26;
    tip.style.width=`${leftSpace>=150?Math.min(280,leftSpace):Math.min(280,innerWidth-24)}px`;tip.hidden=false;
    const bounds=tip.getBoundingClientRect(),fitsLeft=leftSpace>=150;
    const left=fitsLeft?rect.left-bounds.width-14:Math.max(12,Math.min(rect.left,innerWidth-bounds.width-12));
    const top=fitsLeft?rect.top+(rect.height-bounds.height)/2:rect.bottom+9;
    tip.style.left=`${left}px`;tip.style.top=`${Math.max(12,Math.min(top,innerHeight-bounds.height-12))}px`;
  }
  function card(item,src,{power=false,ball=false}={}){
    const button=document.createElement('button');button.type='button';button.className='pause-equipment-card';
    button.setAttribute('aria-label',`${item.title??item.name}. Show details`);button.setAttribute('aria-describedby',tip.id);
    button.classList.toggle('is-current',!!item.current);
    const image=document.createElement('img');image.src=src;image.alt='';image.className=power||ball?'is-power':'';
    const label=document.createElement('span'),type=document.createElement('small'),name=document.createElement('b'),status=document.createElement('span');
    type.textContent=power?'POWER-UP':ball?'BALL':item.variantId?item.type:'CLUB';name.textContent=item.name;
    status.className='pause-equipment-status';status.textContent=power?item.status:ball?(item.id==='standard'?'Standard':item.traits[0]):item.current?'In hand':item.type;
    if(!power&&!ball&&!item.variantId&&!item.current)status.hidden=true;
    label.append(type,name,status);button.append(image,label);
    button.addEventListener('pointerenter',()=>showDetails(button,item,power));
    button.addEventListener('pointerleave',()=>{if(document.activeElement!==button)hideDetails();});
    button.addEventListener('focus',()=>showDetails(button,item,power));button.addEventListener('blur',hideDetails);
    button.addEventListener('click',()=>showDetails(button,item,power));return button;
  }
  function heading(text){const h=document.createElement('h3');h.textContent=text;panel.append(h);}
  function refresh(){
    hideDetails();panel.replaceChildren();const {clubs,ball,power}=pauseEquipmentSnapshot(getState());
    heading('Your clubs');
    if(clubs.length){
      const ids=clubs.map(club=>club.id),variants=Object.fromEntries(clubs.filter(club=>club.variantId).map(club=>[club.id,club.variantId]));
      const images=createClubThumbnails({ids,variants});
      const list=document.createElement('div');list.className='pause-equipment-clubs';
      for(const club of clubs)list.append(card(club,images[club.id]));panel.append(list);
    }else panel.append(paragraph('Pick up your clubs from the groundskeeper.','pause-equipment-empty'));
    heading('Your ball');panel.append(card(ball,createBallThumbnail(ball.id),{ball:true}));
    heading('Your power-up');
    if(power)panel.append(card(power,powerUpIcon(power.id),{power:true}));
    else panel.append(paragraph('Empty · Find an item to carry.','pause-equipment-empty'));
    panel.append(paragraph('Hover or tap an item for details','pause-equipment-hint'));
  }
  const onScroll=()=>hideDetails();panel.addEventListener('scroll',onScroll);window.addEventListener('resize',hideDetails);
  return {refresh,hideDetails,destroy(){hideDetails();panel.remove();tip.remove();root.classList.remove('has-equipment');window.removeEventListener('resize',hideDetails);}};
}
