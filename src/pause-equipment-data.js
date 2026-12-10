import {CLUBS} from './physics.js';
import {BALL_TYPES} from './ball-types.js';

const basics={
  driver:['Long shots from the tee and fairway.','Keep the face square and leave room for the ball to roll.'],
  iron5:['A longer iron for reaching the green from the fairway.','Use it when you need more carry than the 7 iron.'],
  iron7:['A lofted iron for controlled approaches.','Use a shorter swing when the flag is close.'],
  wedge:['High, short approaches and shots out of sand.','Use a small swing near the green.'],
  putter:['Low, rolling shots on the green.','Read the slope and start gently near the cup.'],
  hockey:['A low-flying alternative with plenty of run.','Try a running start for extra power.'],
};

export function pauseEquipmentSnapshot({order,access,equipment,clubId,powerUpSlot}){
  const clubs=order.filter(id=>CLUBS[id]&&access.has(id)).map(id=>{
    const profile=CLUBS[id],variant=equipment.variant(id),[summary,tip]=basics[id];
    return {id,type:profile.name,name:variant?.name??profile.name,variantId:variant?.id,
      title:variant?`${variant.name} ${profile.name}`:profile.name,
      summary:variant?.summary??summary,tip:variant?.tip??tip,traits:variant?.traits??[],current:id===clubId};
  });
  const item=powerUpSlot.item;
  const ball={...(equipment.ball??BALL_TYPES.standard),type:'BALL'};
  return {clubs,ball,power:item?{...item,active:powerUpSlot.active,
    status:powerUpSlot.active?`${Math.ceil(powerUpSlot.remaining)}s remaining`:'U · Use after resuming'}:null};
}
