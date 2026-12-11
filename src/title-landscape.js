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
    const blend=smooth((-z-9)/18);if(!blend)return 0;
    let y=0;for(const hill of hills)y+=hill.height*Math.exp(-(((x-hill.x)/hill.rx)**2+((z-hill.z)/hill.rz)**2));
    return y*blend;
  };
  return {size:384,segments:192,seed:2731,height,
    sample(x,z){
      const dx=(height(x+.1,z)-height(x-.1,z))/.2,dz=(height(x,z+.1)-height(x,z-.1))/.2,length=Math.hypot(dx,1,dz);
      return {height:height(x,z),nx:-dx/length,ny:1/length,nz:-dz/length};
    },fairwayEnd:{z:-3,transition:2}};
}

export function createTitleTreeLayout(terrain){
  let state=12491;const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
  const trees=[],plant=(x,z)=>trees.push({x,z,y:terrain.height(x,z),seed:random(),rotation:random()*Math.PI*2});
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
