export const BALL_TYPES=Object.freeze({
  standard:{id:'standard',name:'Golf ball',title:'Standard golf ball',color:'#fffdf5',ink:'#395263',accent:'#cf674a',pattern:'stripe',roughness:.62,
    summary:'Your everyday golf ball, with balanced flight, bounce and roll.',tip:'Use the alignment stripe to help line up your putts.',traits:['Balanced flight','Normal roll'],
    physics:{power:1,loft:1,spin:1,bounce:1,roll:1,wind:1}},
  firecracker:{id:'firecracker',name:'Firecracker',title:'Firecracker ball',color:'#d96b4d',ink:'#fff0c4',accent:'#663c35',pattern:'bolt',roughness:.5,
    summary:'Hits 15% harder, but face and swing-path mistakes produce stronger curves.',tip:'Swing gently on short holes. The extra power also affects putts.',traits:['15% more power','25% stronger curves'],
    physics:{power:1.15,loft:1,spin:1.25,bounce:.9,roll:1,wind:1}},
  rubber:{id:'rubber',name:'Bumble Bounce',title:'Bumble Bounce ball',color:'#e5b95d',ink:'#fff0c7',accent:'#665640',pattern:'dots',roughness:.38,
    summary:'A springy ball that bounces much higher after landing. Its softer core gives up some shot power.',tip:'Use an open landing area. It can hop straight over the flag.',traits:['50% more bounce','8% less power'],
    physics:{power:.92,loft:1,spin:1,bounce:1.5,roll:1,wind:1}},
  moss:{id:'moss',name:'Mossball',title:'Mossball',color:'#83986a',ink:'#edf0c8',accent:'#3e5e45',pattern:'leaves',roughness:.87,
    summary:'Grips short grass and lands softly, with much less rollout. You lose a little distance.',tip:'Land close to the cup. Longer putts need more swing.',traits:['Strong grass grip','Soft bounce','5% less power'],
    physics:{power:.95,loft:1,spin:1,bounce:.55,roll:1.7,wind:1}},
  anchor:{id:'anchor',name:'Steady Eddy',title:'Steady Eddy ball',color:'#7897a6',ink:'#f3dfaa',accent:'#3e5966',pattern:'stars',roughness:.6,
    summary:'A heavier-feeling ball with half the sideways spin and much less wind drift, in exchange for distance.',tip:'Useful on windy holes. It still follows the face direction, so line up carefully.',traits:['50% less curve','55% less wind drift','10% less power'],
    physics:{power:.9,loft:1,spin:.5,bounce:.8,roll:1.08,wind:.45}},
  skipper:{id:'skipper',name:'Sunset Skipper',title:'Sunset Skipper ball',color:'#d58e6a',ink:'#fff0ce',accent:'#567f83',pattern:'waves',roughness:.53,
    summary:'Launches lower and runs farther along short grass. It is harder to stop on a small green.',tip:'Play low running approaches. It does not skip across water.',traits:['25% lower launch angle','Longer rollout','Lively bounce'],
    physics:{power:1.03,loft:.75,spin:1,bounce:1.2,roll:.75,wind:1}},
});
export const BALL_TYPE_IDS=Object.keys(BALL_TYPES);
export const BALL_TYPE_STORAGE_KEY='free-golf-ball-type-v1';
export const ballType=id=>BALL_TYPES[id]??BALL_TYPES.standard;
export function readBallType(storage){
  try{return ballType(storage?.getItem(BALL_TYPE_STORAGE_KEY)).id;}catch{return 'standard';}
}
export function rollBallType(random=Math.random,previous='standard'){
  const choices=BALL_TYPE_IDS.filter(id=>id!=='standard'&&id!==previous);
  const value=Number(random()),index=Number.isFinite(value)?Math.max(0,Math.min(choices.length-1,Math.floor(value*choices.length))):0;
  return choices[index];
}

let equipped='standard';const listeners=new Set();
export function equippedBallType(){return BALL_TYPES[equipped];}
export function equipBallType(id,storage){
  const next=ballType(id).id;
  if(storage)try{storage.setItem(BALL_TYPE_STORAGE_KEY,next);}catch{}
  if(next===equipped)return BALL_TYPES[next];
  equipped=next;for(const update of listeners)update(BALL_TYPES[next]);
  return BALL_TYPES[next];
}
export function onBallTypeChange(update){listeners.add(update);return ()=>listeners.delete(update);}
