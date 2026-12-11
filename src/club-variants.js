import {EXTRA_CLUB_VARIANTS} from './club-variant-catalog.js';
export const STARTER_CLUB_IDS=['driver','wedge','putter'];
export const CLUB_VARIANTS={
  driver:{
    faithful:{id:'faithful',name:'Old Faithful',color:'#465246',summary:'A dependable driver with balanced flight and normal bounce.',tip:'Use it from the tee for long shots. Keep the face square for straight flight.',traits:['Balanced flight','Normal bounce'],physics:{}},
    boomstick:{id:'boomstick',name:'Boomstick',color:'#a76b48',summary:'More launch power, but swing-path and face mistakes make bigger curves.',tip:'Start with a controlled swing. You do not need full power on shorter holes.',traits:['More power','Bigger curves'],physics:{transfer:2.28,spinScale:1.55,speedLimit:78}},
    skipper:{id:'skipper',name:'Skipper',color:'#6b8055',summary:'Flies low, bounces eagerly and runs farther on short grass.',tip:'Aim for open fairway. It can skip past the flag and will not clear tall obstacles.',traits:['Low flight','Lively bounce','Extra roll'],physics:{loft:5,restitution:.58,rollResistanceScale:.78}},
  },
  wedge:{
    trusty:{id:'trusty',name:'Trusty',color:'#a6ad98',summary:'A versatile wedge for short approaches and escaping sand.',tip:'Use a shorter swing near the green. It works much better from a bunker than the driver.',traits:['Lofted approach','Good from sand'],physics:{}},
    cloud:{id:'cloud',name:'Cloud Nine',color:'#93a9ac',summary:'Pops the ball much higher, with less forward power and a softer landing.',tip:'Lob over bunkers and obstacles. Allow for the high flight; it is not a long-distance club.',traits:['High lob','Shorter carry','Soft landing'],physics:{loft:72,transfer:.80,restitution:.09}},
    sticky:{id:'sticky',name:'Sticky',color:'#7c8c63',summary:'Lands softly and grips short grass for much less rollout.',tip:'Land close to your target. It helps stop an approach instead of rolling up to a distant flag.',traits:['Soft landing','Strong turf grip'],physics:{restitution:.08,rollResistanceScale:2.1}},
  },
  putter:{
    classic:{id:'classic',name:'Straight Shooter',color:'#465246',summary:'A reliable ground roll for lining up putts.',tip:'Read the slope and use small swings near the cup. The ball stays low.',traits:['Ground roll','Balanced power'],physics:{}},
    feather:{id:'feather',name:'Feather Touch',color:'#b3956c',summary:'A gentler strike makes short putts easier to control.',tip:'You can use a little more swing on short putts. Long uphill putts need extra power.',traits:['Gentle strike','Short-putt control'],physics:{transfer:.55}},
    runner:{id:'runner',name:'Runner',color:'#69856b',summary:'Hits a little harder and keeps rolling longer on short grass.',tip:'Start with less power, especially downhill. Save the extra roll for long putts.',traits:['Extra power','Longer rollout'],physics:{transfer:1.03,rollResistanceScale:.70}},
  },
};
for(const [id,variants] of Object.entries(EXTRA_CLUB_VARIANTS))CLUB_VARIANTS[id]={...CLUB_VARIANTS[id],...variants};
export function clubVariant(clubId,variantId){return CLUB_VARIANTS[clubId]?.[variantId]??null;}
export function cleanStarterClubSet(value){
  if(!value||typeof value!=='object'||!STARTER_CLUB_IDS.every(id=>clubVariant(id,value[id])))return null;
  return Object.fromEntries(STARTER_CLUB_IDS.map(id=>[id,value[id]]));
}
export function rollStarterClubSet(random=Math.random,previous=null){
  const keys=Object.fromEntries(STARTER_CLUB_IDS.map(id=>[id,Object.keys(CLUB_VARIANTS[id])]));
  const set=Object.fromEntries(STARTER_CLUB_IDS.map(id=>[id,keys[id][Math.min(keys[id].length-1,Math.max(0,Math.floor(random()*keys[id].length)))]]));
  if(STARTER_CLUB_IDS.every(id=>set[id]===keys[id][0]))set.driver=keys.driver[1];
  if(previous&&STARTER_CLUB_IDS.every(id=>set[id]===previous[id]))set.driver=keys.driver[(keys.driver.indexOf(set.driver)+1)%keys.driver.length];
  return set;
}
export function applyClubVariantAppearance(rig,variant){
  rig.root.userData.clubVariant=variant?.id??null;
  const tint=(material,scale=1)=>{
    if(!material?.color)return;
    material.userData.variantBaseColor??=material.color.getHex();
    if(variant)material.color.set(variant.color).multiplyScalar(scale);
    else material.color.setHex(material.userData.variantBaseColor);
  };
  for(const name of ['Rounded matte driver crown','Rounded wedge forging','Simple rounded pocket mallet','Swept cavity iron','Curved wooden hockey blade']){
    const part=rig.root.getObjectByName(name);tint(part?.material);
  }
  tint(rig.grip?.material,.65);
}
