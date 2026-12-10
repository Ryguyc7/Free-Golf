import {CLUBS,CLUB_ORDER} from './physics.js';
import {CLUB_VARIANTS,clubVariant} from './club-variants.js';
import {BALL_TYPES,equipBallType} from './ball-types.js';

export const ADMIN_EQUIPMENT_KEY='free-golf-admin-equipment-v1';
export const ADMIN_BALLS=Object.values(BALL_TYPES);
export function adminClubChoices(id){
  if(!CLUBS[id])return [];
  return [{id:'base',name:'Original',summary:`The original ${CLUBS[id].name.toLowerCase()}.`},...Object.values(CLUB_VARIANTS[id]??{})];
}

// Testing overrides have their own session key. They never replace the
// groundskeeper's loan, change its collected flag or grant permanent unlocks.
export function createAdminEquipment(base,{storage=null}={}){
  let enabled=false,currentClub='driver',choices={},ballOverride=null;
  try{
    const saved=JSON.parse(storage?.getItem(ADMIN_EQUIPMENT_KEY)??'null');
    if(Object.hasOwn(BALL_TYPES,saved?.ball))ballOverride=saved.ball;
    if(saved?.enabled===true&&CLUBS[saved.club]){
      enabled=true;currentClub=saved.club;
      for(const [id,variant] of Object.entries(saved.variants??{}))if(CLUBS[id]&&(variant==='base'||clubVariant(id,variant)))choices[id]=variant;
    }
  }catch{}
  if(ballOverride!==null)equipBallType(ballOverride);
  const save=()=>{try{storage?.setItem(ADMIN_EQUIPMENT_KEY,JSON.stringify({enabled,club:currentClub,variants:choices,ball:ballOverride}));}catch{}};
  const variant=id=>enabled&&id in choices?clubVariant(id,choices[id]):base.variant(id);
  const selectClub=(id,value='base')=>{
    if(!CLUBS[id]||(value!=='base'&&!clubVariant(id,value)))return false;
    enabled=true;currentClub=id;choices[id]=value;save();return true;
  };
  const selectBall=id=>{
    if(!Object.hasOwn(BALL_TYPES,id))return false;
    ballOverride=id;equipBallType(id);save();return true;
  };
  const equipment=new Proxy(base,{get(target,key){
    if(key==='ball'&&ballOverride!==null)return BALL_TYPES[ballOverride];
    if(enabled){
      if(key==='available')return true;
      if(key==='required')return false;
      if(key==='has')return id=>CLUB_ORDER.includes(id);
      if(key==='variant')return variant;
      if(key==='displayVariants')return {...target.displayVariants,...choices};
      if(key==='selectVariant')return selectClub;
    }
    const value=Reflect.get(target,key,target);return typeof value==='function'?value.bind(target):value;
  }});
  return {equipment,get enabled(){return enabled;},get currentClub(){return currentClub;},selectClub,selectBall,
    clear(){enabled=false;choices={};currentClub='driver';ballOverride=null;equipBallType(base.ball.id);save();},
  };
}
