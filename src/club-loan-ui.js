import {CLUBS} from './physics.js';
import {STARTER_CLUB_IDS,clubVariant} from './club-variants.js';
import {createClubThumbnails} from './club-thumbnails.js';
import {equippedBallType} from './ball-types.js';
import {createBallThumbnail} from './ball-thumbnail.js';
import './club-loan-ui.css';

export function createClubLoanUI({parent=document.body,onOpen=()=>{},onClose=()=>{}}={}){
  const root=document.createElement('section');root.className='club-loan-overlay';root.hidden=true;
  root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');root.setAttribute('aria-labelledby','club-loan-heading');
  root.innerHTML='<div class="club-loan-panel"><header><small>FROM THE GROUNDSKEEPER</small><h1 id="club-loan-heading">Your gear</h1><p>One driver. One wedge. One putter. And a ball with a character of its own.</p></header><div class="club-loan-cards"></div><footer><button type="button" class="game-interact">Let’s play</button><p>Want different gear? Talk to the groundskeeper again.</p></footer></div>';
  parent.append(root);const cards=root.querySelector('.club-loan-cards'),done=root.querySelector('button');let active=false;
  function close(){if(!active)return;active=false;root.hidden=true;document.body.classList.remove('club-loan-open');onClose();}
  done.addEventListener('click',close);
  function keydown(event){
    if(!active)return;
    event.stopImmediatePropagation();
    if(['Escape','Enter','Space'].includes(event.code)){event.preventDefault();close();}
    else if(event.code==='Tab'){event.preventDefault();done.focus();}
  }
  document.addEventListener('keydown',keydown,true);
  return {get active(){return active;},open(variants,{bonus=null}={}){
    root.querySelector('footer p').textContent=bonus?`The keeper also gave you ${bonus}. Press U to use it. Talk to him again for another set.`:'Want a different set? Talk to the groundskeeper again.';
    const images=createClubThumbnails({ids:STARTER_CLUB_IDS,variants});cards.replaceChildren();
    for(const id of STARTER_CLUB_IDS){
      const variant=clubVariant(id,variants[id]),card=document.createElement('article');card.className='club-loan-card';
      const type=document.createElement('small');type.textContent=CLUBS[id].name;
      const image=document.createElement('img');image.src=images[id];image.alt=`${variant.name} ${CLUBS[id].name}`;
      const title=document.createElement('h2');title.textContent=variant.name;
      const traits=document.createElement('p');traits.className='club-loan-traits';traits.textContent=variant.traits.join(' · ');
      const summary=document.createElement('p');summary.textContent=variant.summary;
      const tip=document.createElement('p');tip.className='club-loan-tip';const label=document.createElement('strong');label.textContent='Keeper’s tip';tip.append(label,document.createTextNode(variant.tip));
      card.append(type,image,title,traits,summary,tip);cards.append(card);
    }
    const ball=equippedBallType(),card=document.createElement('article');card.className='club-loan-card';
    const type=document.createElement('small');type.textContent='Your ball';
    const image=document.createElement('img');image.src=createBallThumbnail(ball.id);image.alt=ball.title;
    const title=document.createElement('h2');title.textContent=ball.name;
    const traits=document.createElement('p');traits.className='club-loan-traits';traits.textContent=ball.traits.join(' · ');
    const summary=document.createElement('p');summary.textContent=ball.summary;
    const tip=document.createElement('p');tip.className='club-loan-tip';const label=document.createElement('strong');label.textContent='Keeper’s tip';tip.append(label,document.createTextNode(ball.tip));
    card.append(type,image,title,traits,summary,tip);cards.append(card);
    active=true;root.hidden=false;document.body.classList.add('club-loan-open');onOpen();done.focus({preventScroll:true});
  },close,destroy(){active=false;root.remove();document.body.classList.remove('club-loan-open');document.removeEventListener('keydown',keydown,true);}};
}
