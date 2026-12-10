const smooth=(a,b,value)=>{const t=Math.max(0,Math.min(1,(value-a)/(b-a)));return t*t*(3-2*t);};
export function routeDistance(x,z,route){
  let distance=Infinity;
  for(let i=1;i<route.length;i++){
    const a=route[i-1],b=route[i],dx=b.x-a.x,dz=b.z-a.z;
    const t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz)));
    distance=Math.min(distance,Math.hypot(x-a.x-dx*t,z-a.z-dz*t));
  }
  return distance;
}
export function courseTeeWeight(x,z,holes){
  let weight=0;
  for(const {tee} of holes){
    if(Math.abs(x-tee.x)>5.5||Math.abs(z-tee.z)>5.5)continue;
    weight=Math.max(weight,1-smooth(3.2,5.5,Math.hypot(x-tee.x,z-tee.z)));
  }
  return weight;
}
export function routeFairwayWeight(x,z,hole){
  return 1-smooth(hole.width-1.5,hole.width+2.5,routeDistance(x,z,hole.route));
}

// Bounds reject the other holes before doing any segment or green calculations.
// This keeps the 18-hole surface inexpensive even with the grass fill enabled.
export function courseSurfaceGLSL(holes){
  const n=value=>Number(value).toFixed(5),v=p=>`vec2(${n(p.x)},${n(p.z)})`;
  const tees=holes.map(h=>`if(all(lessThan(abs(p-${v(h.tee)}),vec2(5.5))))tee=max(tee,1.0-smoothstep(3.2,5.5,distance(p,${v(h.tee)})));`).join('\n');
  const routes=holes.map((h,i)=>{
    const b=h.bounds;
    const segments=h.route.slice(1).map((point,j)=>`d=min(d,courseSegment(p,${v(h.route[j])},${v(point)}));`).join('\n');
    return `if(all(greaterThanEqual(p,vec2(${n(b.minX)},${n(b.minZ)})))&&all(lessThanEqual(p,vec2(${n(b.maxX)},${n(b.maxZ)})))){
      float d=10000.0;${segments}
      fairway=max(fairway,1.0-smoothstep(${n(h.width-1.5)},${n(h.width+2.5)},d));
      vec2 offset=(p-${v(h)})*vec2(1.0,1.12)/${n(h.greenScale)};
      float angle=atan(offset.y,offset.x);
      float edge=sin(angle*3.0+${n(i)})*.3+cos(angle*5.0-${n(i)})*.18;
      green=max(green,1.0-smoothstep(3.5,5.4,length(offset)+edge));
    }`;
  }).join('\n');
  return `float courseSegment(vec2 p,vec2 a,vec2 b){vec2 d=b-a;return distance(p,a+d*clamp(dot(p-a,d)/dot(d,d),0.0,1.0));}
    float teeBoxWeight(vec2 p){float tee=0.0;${tees}return tee;}
    vec3 grassSurface(vec2 p){float fairway=0.0,green=teeBoxWeight(p);${routes}
    return vec3((1.0-fairway)*(1.0-green),fairway*(1.0-green),green);}`;
}
