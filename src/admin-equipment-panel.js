import {CLUBS,CLUB_ORDER} from './physics.js';
import {POWER_UPS,POWER_UP_IDS} from './power-ups.js';
import {ADMIN_BALLS,adminClubChoices} from './admin-equipment.js';

export function createAdminEquipmentPanel(doc,{getState,onClub,onBall,onResetBall,onPower,onClear}){
  const root=doc.createElement('section');root.className='admin-equipment';root.setAttribute('aria-label','Admin equipment');
  const status=doc.createElement('p');status.className='admin-equipment-status';status.setAttribute('role','status');
  const make=(tag,text,className='')=>{const node=doc.createElement(tag);node.textContent=text;node.className=className;return node;};
  const option=(name,value)=>{const node=make('option',name);node.value=value;return node;};
  const field=text=>{const node=doc.createElement('fieldset');node.append(make('legend',text));root.append(node);return node;};
  const select=(parent,label,options)=>{
    const node=doc.createElement('select');node.setAttribute('aria-label',label);const wrapper=make('label',label);
    node.append(...options.map(([id,name])=>option(name,id)));wrapper.append(node);parent.append(wrapper);return node;
  };
  const button=(parent,label,action)=>{const node=make('button',label,'admin-equipment-button');node.type='button';node.addEventListener('click',action);parent.append(node);return node;};
  const clubs=field('Clubs'),club=select(clubs,'Test club',CLUB_ORDER.map(id=>[id,CLUBS[id].name]));
  const variant=select(clubs,'Test club variant',[]),clubInfo=make('p','','admin-equipment-description');clubs.append(clubInfo);
  function describeClub(){clubInfo.textContent=adminClubChoices(club.value).find(v=>v.id===variant.value)?.summary??'';}
  function refreshVariants(value='base'){
    variant.replaceChildren(...adminClubChoices(club.value).map(v=>option(v.name,v.id)));
    variant.value=adminClubChoices(club.value).some(v=>v.id===value)?value:'base';describeClub();
  }
  club.addEventListener('change',()=>refreshVariants());variant.addEventListener('change',describeClub);
  button(clubs,'Equip club',()=>{onClub(club.value,variant.value);status.textContent=`Equipped ${variant.selectedOptions[0].textContent} ${CLUBS[club.value].name}. Resume to test.`;});
  const balls=field('Ball'),ball=select(balls,'Test ball',ADMIN_BALLS.map(v=>[v.id,v.name]));
  const ballInfo=make('p','','admin-equipment-description');balls.append(ballInfo);
  function describeBall(){const item=ADMIN_BALLS.find(v=>v.id===ball.value);ballInfo.textContent=item?`${item.summary} ${item.tip}`:'';}
  ball.addEventListener('change',describeBall);
  button(balls,'Use ball',()=>{onBall(ball.value);status.textContent=`${ADMIN_BALLS.find(v=>v.id===ball.value)?.name??'Golf ball'} selected. Resume to test.`;});
  button(balls,'Reset ball at tee',()=>{onResetBall();status.textContent='Ball and player returned to the tee.';});
  const powers=field('Power-up'),power=select(powers,'Test power-up',[['none','None'],...POWER_UP_IDS.map(id=>[id,POWER_UPS[id].name])]);
  const powerInfo=make('p','','admin-equipment-description');powers.append(powerInfo);
  function describePower(){const item=POWER_UPS[power.value];powerInfo.textContent=item?`${item.benefit}. ${item.drawback} Lasts ${item.duration}s.`:'Clear the held item and any active power-up.';}
  power.addEventListener('change',describePower);
  button(powers,'Give power-up',()=>{onPower(power.value,false);status.textContent=power.value==='none'?'Power-up cleared.':`${POWER_UPS[power.value].name} ready. Press U after resuming.`;});
  button(powers,'Activate now',()=>{onPower(power.value,true);status.textContent=power.value==='none'?'Power-up cleared.':`${POWER_UPS[power.value].name} active. Its timer resumes with the game.`;});
  button(root,'Restore normal gear',()=>{onClear();refresh();status.textContent='Normal club access and the groundskeeper’s club and ball choices restored.';});
  root.append(status);
  function refresh(){
    const state=getState();club.value=CLUBS[state.clubId]?state.clubId:'driver';
    ball.value=ADMIN_BALLS.some(v=>v.id===state.ballId)?state.ballId:'standard';describeBall();
    refreshVariants(state.variantId??'base');power.value=POWER_UPS[state.powerId]?state.powerId:'none';describePower();
  }
  refresh();return {root,refresh};
}
