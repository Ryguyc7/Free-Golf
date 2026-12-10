// Authored holes use their own tee and route, rather than sharing the range tee.
// Coordinates are metres. The overview is also the scorecard's authored routing.
import { routeDistance } from './course-surfaces.js';
import { createRetryState } from './shot-retries.js';
const designs=[
  ['First Light',4,[[-94,-12],[0,4],[94,12]],9,1.35,3],
  ['Water Lily',3,[[-57,-19],[52,19]],8,1.65,0],
  ['The Long Bend',5,[[-103,-24],[-35,32],[38,-30],[103,23]],10,1.5,4],
  ['Left Turn',4,[[-95,-25],[-8,-27],[93,30]],8,1.4,2],
  ['High Meadow',4,[[-91,12],[8,-8],[96,-15]],11,1.6,8],
  ['The Drop',3,[[-53,25],[57,-23]],8,1.25,-4],
  ['Pine Passage',4,[[-96,0],[-10,13],[94,-12]],6.8,1.4,2],
  ['Island Green',5,[[-103,-27],[-30,24],[38,8],[102,-20]],9,1.65,1],
  ['Right Turn',4,[[-94,27],[-15,28],[94,-30]],8.5,1.5,3],
  ['Twin Sands',4,[[-97,-17],[7,10],[97,18]],9.5,1.4,0],
  ['Serpentine',5,[[-103,22],[-40,-31],[38,31],[103,-22]],8,1.6,5],
  ['Little Bowl',3,[[-46,-19],[51,19]],8.5,1.75,-3],
  ['Ridge Run',4,[[-98,-22],[-8,-4],[96,25]],7.2,1.3,7],
  ['Crescent Bay',4,[[-94,25],[-5,-25],[96,18]],10,1.6,1],
  ['Homeward',5,[[-103,-25],[-36,30],[38,-26],[103,25]],11,1.55,4],
  ['Bunker Alley',4,[[-96,18],[3,-7],[96,-18]],8,1.4,2],
  ['Last Carry',3,[[-59,8],[59,-9]],7.8,1.5,0],
  ['The Finishing Rise',4,[[-98,-24],[-3,21],[99,5]],9,1.7,6],
];

export function createChampionshipLayout(){
  const bunkers=[],ponds=[],hills=[];
  const holes=designs.map(([name,par,points,width,greenScale,rise],index)=>{
    const row=Math.floor(index/3),slot=index%3,direction=row%2===0?1:-1;
    const cx=(row%2===0?slot-1:1-slot)*235,cz=-300+row*120;
    const route=points.map(([x,z])=>({x:cx+x*direction,z:cz+z}));
    const tee={...route[0]},green=route.at(-1),lead=route[1];
    const yaw=Math.atan2(green.z-tee.z,tee.x-green.x);
    // The player stands beside the ball; the stock square swing travels -X.
    tee.yaw=Math.atan2(lead.z-tee.z,tee.x-lead.x);
    const length=route.slice(1).reduce((sum,p,i)=>sum+Math.hypot(p.x-route[i].x,p.z-route[i].z),0);
    const bounds={minX:Math.min(...route.map(p=>p.x))-width-13,maxX:Math.max(...route.map(p=>p.x))+width+13,
      minZ:Math.min(...route.map(p=>p.z))-width-13,maxZ:Math.max(...route.map(p=>p.z))+width+13};
    // Different greenside positions and fairway traps create different approaches.
    const sides=index%2===0?[-1,1]:[-1];
    for(const side of sides)bunkers.push({hole:index+1,x:green.x-direction*(7+index%3),z:green.z+side*(9+index%4),
      rx:3.1+index%4*.75,rz:2.2+index%3*.55,rotation:yaw+side*.45,depth:.5+index%4*.1});
    if(par>=4){const p=route[1];bunkers.push({hole:index+1,x:p.x+direction*8,z:p.z+(index%2?1:-1)*(width+4),
      rx:4.5+index%3,rz:2.5,rotation:.3*index,depth:.65});}
    if(rise)hills.push({hole:index+1,x:green.x+direction*14,z:green.z,radius:34,height:rise});
    return {id:index+1,name,par,...green,tee,route,width,greenScale,length,bounds};
  });
  for(const index of [1,13,16]){
    const hole=holes[index],a=hole.route[0],b=hole.route[1];
    ponds.push({hole:index+1,x:a.x+(b.x-a.x)*.54,z:a.z+(b.z-a.z)*.54,rx:index===13?16:12,rz:index===13?20:15});
  }
  const island=holes[7];ponds.push({hole:8,x:island.x,z:island.z,rx:22,rz:24});
  const approachBunker=bunkers.find(bunker=>bunker.hole===8);
  approachBunker.x=island.x-43;approachBunker.z=island.z+10;
  return {holes,bunkers,ponds,hills};
}

export function championshipHoleIndex(index){return Number.isInteger(index)&&index>=0&&index<designs.length?index:0;}

// Build only the current hole, centred on its own forested island. The other
// seventeen routings are scorecard data, not terrain, flags or distant scenery.
export function createHoleIslandLayout(index=0){
  index=championshipHoleIndex(index);
  const overview=createChampionshipLayout(),source=overview.holes[index];
  const cx=(Math.min(...source.route.map(p=>p.x))+Math.max(...source.route.map(p=>p.x)))/2;
  const cz=(Math.min(...source.route.map(p=>p.z))+Math.max(...source.route.map(p=>p.z)))/2;
  const local=point=>({...point,x:point.x-cx,z:point.z-cz});
  const bounds={minX:source.bounds.minX-cx,maxX:source.bounds.maxX-cx,minZ:source.bounds.minZ-cz,maxZ:source.bounds.maxZ-cz};
  const hole={...local(source),tee:local(source.tee),route:source.route.map(local),bounds};
  const shoreWidth=30+hole.width*1.8,margin=shoreWidth*1.2+8;
  const islandRadius=(x,z)=>routeDistance(x,z,hole.route)/(shoreWidth*(1+.055*Math.sin(x*.035+index)+.035*Math.cos(z*.06-index)));
  const sceneryBounds={minX:Math.min(...hole.route.map(p=>p.x))-margin,maxX:Math.max(...hole.route.map(p=>p.x))+margin,
    minZ:Math.min(...hole.route.map(p=>p.z))-margin,maxZ:Math.max(...hole.route.map(p=>p.z))+margin,spacing:8};
  const hazards=kind=>overview[kind].filter(item=>item.hole===hole.id).map(local);
  return {hole,index,roundHoles:overview.holes,bunkers:hazards('bunkers'),ponds:hazards('ponds'),hills:hazards('hills'),islandRadius,sceneryBounds};
}

export class CourseRound{
  constructor(holes){this.holes=holes;this.strokes=holes.map(()=>null);this.retryState=createRetryState();}
  reset(){this.strokes.fill(null);Object.assign(this.retryState,createRetryState());}
  record(index,strokes){
    if(!Number.isInteger(index)||index<0||index>=this.holes.length||!Number.isInteger(strokes)||strokes<1)return false;
    this.strokes[index]=strokes;return true;
  }
  clear(index){this.strokes[index]=null;}
  get played(){return this.strokes.filter(value=>value!==null).length;}
  get total(){return this.strokes.reduce((sum,value)=>sum+(value??0),0);}
  get relative(){return this.strokes.reduce((sum,value,i)=>sum+(value===null?0:value-this.holes[i].par),0);}
  get complete(){return this.played===this.holes.length;}
}
