import {withCourseBunkers,bunkerRadius} from './bunkers.js';
import {withPondBanks} from './pond-banks.js';

export const TITLE_BUNKERS=Object.freeze([
  {x:-7.2,z:68,rx:3.3,rz:2.3,rotation:.3,depth:.48},
  {x:6.4,z:51,rx:2.6,rz:4,rotation:-.4,depth:.55},
  {x:-6.7,z:23,rx:2.8,rz:4.2,rotation:.25,depth:.5},
].map(Object.freeze));
export const TITLE_POND=Object.freeze({x:10.5,z:34,rx:5.6,rz:8.5,waterLevel:-.38});
export const TITLE_TEE=Object.freeze({x:0,z:.8,width:4.8,length:4.2,corner:.5,yaw:Math.PI/2});
export function titlePondRadius(x,z){
  const u=(x-TITLE_POND.x)/TITLE_POND.rx,v=(z-TITLE_POND.z)/TITLE_POND.rz,angle=Math.atan2(v,u);
  return Math.hypot(u,v)/(1+.055*Math.sin(angle*3)+.035*Math.cos(angle*5));
}
export const titleTeeContains=(x,z)=>Math.abs(x-TITLE_TEE.x)<TITLE_TEE.width/2+.12&&Math.abs(z-TITLE_TEE.z)<TITLE_TEE.length/2+.12;

const hills=[
  {x:-46,z:-50,rx:37,rz:31,height:8},
  {x:48,z:-70,rx:43,rz:37,height:12},
  {x:-17,z:-106,rx:47,rz:35,height:14},
  {x:-93,z:-96,rx:44,rz:42,height:11},
  {x:99,z:-121,rx:48,rz:42,height:10},
];
const smooth=value=>{const t=Math.max(0,Math.min(1,value));return t*t*(3-2*t);};

export function createTitleTerrain(){
  const height=(x,z)=>{
    const blend=smooth((-z-9)/18);
    let y=0;for(const hill of hills)y+=hill.height*Math.exp(-(((x-hill.x)/hill.rx)**2+((z-hill.z)/hill.rz)**2));
    return y*blend-1.7*(1-smooth((titlePondRadius(x,z)-.42)/.82));
  };
  const base={size:384,segments:192,step:2,seed:2731,height,
    sample(x,z){
      const dx=(height(x+.1,z)-height(x-.1,z))/.2,dz=(height(x,z+.1)-height(x,z-.1))/.2,length=Math.hypot(dx,1,dz);
      return {height:height(x,z),nx:-dx/length,ny:1/length,nz:-dz/length};
    },fairwayEnd:{z:-3,transition:2}};
  // Reuse the smooth local bank mesh without the gameplay ponds' cliff walls.
  const {ponds,...banks}=withPondBanks({...base,ponds:[TITLE_POND]},height);
  const terrain=withCourseBunkers(banks,TITLE_BUNKERS,{step:.2}),sandWeight=terrain.sandWeight;
  return {...terrain,titlePond:TITLE_POND,sandWeight:(x,z)=>Math.max(sandWeight(x,z),
    titlePondRadius(x,z)<1.04||titleTeeContains(x,z)?1:0)};
}

export function createTitleTreeLayout(terrain){
  let state=12491;const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
  const trees=[],plant=(x,z)=>{
    const seed=random(),rotation=random()*Math.PI*2;
    if(titlePondRadius(x,z)<1.4||TITLE_BUNKERS.some(b=>bunkerRadius(x,z,b)<1.5))return;
    trees.push({x,z,y:terrain.height(x,z),seed,rotation});
  };
  // Deep, staggered groves fill the skyline. Distant trees use the existing
  // cached views, so the extra forest does not add hundreds of leaf draws.
  for(let row=0;row<26;row++)for(let column=0;column<41;column++){
    const x=(column-20)*4.7+(row%2)*2.35+(random()-.5)*3.5;
    const z=-18-row*5.6+(random()-.5)*4;
    plant(x,z);
  }
  // Keep the sign and the short foreground fairway clear, with nearby trees
  // framing its sides rather than obscuring the title.
  for(const side of [-1,1])for(let i=0;i<32;i++)plant(side*(13+random()*30),-10+random()*29);
  // Continue the forest along the approach without planting in the fairway.
  for(const side of [-1,1])for(let row=0;row<13;row++)for(let column=0;column<3;column++){
    plant(side*(13+column*7+random()*4),20+row*5.4+(random()-.5)*3);
  }
  return trees;
}
