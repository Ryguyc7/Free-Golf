const randomSource=initial=>{let seed=initial;return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};};

export const CLOUD_SKY_RADIUS=360;
export const CLOUD_COUNT=64;
export const CLOUD_ANGULAR_GAP=.045;

// Space the complete visible silhouettes, including clouds at different heights.
export function cloudAngularSeparation(a,b){
  const dot=(a.x*b.x+a.y*b.y+a.z*b.z)/(Math.hypot(a.x,a.y,a.z)*Math.hypot(b.x,b.y,b.z));
  return Math.acos(Math.max(-1,Math.min(1,dot)));
}

export function createCloudLayout(families,{count=CLOUD_COUNT,seed=9331,gap=CLOUD_ANGULAR_GAP}={}){
  const random=randomSource(seed),layout=[];
  for(let index=0;index<count;index++){
    const family=index%families.length,{size,radius}=families[family];
    const scale=size*(.80+random()*.45),vertical=.85+random()*.25;
    const bound=radius*scale*Math.max(1,vertical);
    const angularRadius=Math.asin(bound/CLOUD_SKY_RADIUS);
    let placed=null;
    for(let attempt=0;attempt<20000;attempt++){
      // Both hemispheres let wind bring clouds over the horizon continuously.
      const y=(random()*2-1)*CLOUD_SKY_RADIUS;
      const angle=random()*Math.PI*2,horizontal=Math.sqrt(CLOUD_SKY_RADIUS**2-y*y);
      const candidate={x:Math.cos(angle)*horizontal,y,z:Math.sin(angle)*horizontal,radius:bound,angularRadius};
      if(layout.every(other=>cloudAngularSeparation(candidate,other)>=angularRadius+other.angularRadius+gap)){
        placed=candidate;break;
      }
    }
    if(!placed)continue;
    layout.push({...placed,family,scale:[scale,scale*vertical,scale],
      rotation:[(random()-.5)*.12,Math.PI/2-Math.atan2(placed.z,placed.x)+(random()-.5)*.8,(random()-.5)*.12],
      variant:Math.floor(random()*3),phase:random()*Math.PI*2});
  }
  return layout;
}
