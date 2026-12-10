import * as THREE from 'three';

const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};

export function createCartParkingLayout({sign=null,tee={x:0,z:-1.25,yaw:0}}={}){
  let origin,front,right;
  if(sign){
    sign.updateWorldMatrix(true,false);origin=sign.getWorldPosition(new THREE.Vector3());
    front=new THREE.Vector3(0,0,1).transformDirection(sign.matrixWorld);right=new THREE.Vector3(1,0,0).transformDirection(sign.matrixWorld);
  }else{
    origin=new THREE.Vector3(tee.x,0,tee.z);front=new THREE.Vector3(-Math.sin(tee.yaw??0),0,-Math.cos(tee.yaw??0));
    right=new THREE.Vector3(-front.z,0,front.x);
  }
  // Hub spaces run outward from the sign. Keep the two pads side by side;
  // carts take their heading directly from these same parking spots.
  const turn=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),sign?0:Math.PI/2);
  const centre=origin.clone().addScaledVector(right,3.45+2.35/2).addScaledVector(front,sign?1.75:1);
  const parkedFront=front.clone().applyQuaternion(turn);
  return [0,1].map(i=>{
    const position=origin.clone().addScaledVector(right,3.45+i*2.35).addScaledVector(front,sign?1.75:1);
    position.sub(centre).applyQuaternion(turn).add(centre);
    return {x:position.x,z:position.z,yaw:Math.atan2(parkedFront.x,parkedFront.z),rx:.94,rz:1.98,seed:5+i*17};
  });
}

function local(x,z,spot){
  const c=Math.cos(spot.yaw),s=Math.sin(spot.yaw),dx=x-spot.x,dz=z-spot.z;
  return {x:dx*c-dz*s,z:dx*s+dz*c};
}

export function nearCartParking(x,z,spots=[],margin=0){
  return spots.some(spot=>{const p=local(x,z,spot);return Math.abs(p.x)<spot.rx+margin&&Math.abs(p.z)<spot.rz+margin;});
}

export function cartParkingWeight(x,z,spots=[]){
  let weight=0;
  for(const spot of spots){
    const extent=spot.rx+spot.rz;
    if(Math.abs(x-spot.x)>extent||Math.abs(z-spot.z)>extent)continue;
    const p=local(x,z,spot),u=p.x/spot.rx,v=p.z/spot.rz,angle=Math.atan2(v,u);
    const edge=1+.045*Math.sin(angle*3+spot.seed)+.025*Math.sin(angle*7-spot.seed)+.018*Math.sin(p.x*5+p.z*3);
    const radius=Math.pow(Math.abs(u)**2.8+Math.abs(v)**2.8,1/2.8)/edge;
    weight=Math.max(weight,1-smooth(.84,1.12,radius));
  }
  return weight;
}

export function cartParkingGLSL(spots=[]){
  const f=n=>Number(n).toFixed(6);
  return `vec2 cartParkingWear(vec2 world){
    float coverage=0.0;float tireWear=0.0;
    ${spots.map(spot=>`{
      vec2 delta=world-vec2(${f(spot.x)},${f(spot.z)});
      vec2 p=vec2(delta.x*${f(Math.cos(spot.yaw))}-delta.y*${f(Math.sin(spot.yaw))},delta.x*${f(Math.sin(spot.yaw))}+delta.y*${f(Math.cos(spot.yaw))});
      vec2 uv=p/vec2(${f(spot.rx)},${f(spot.rz)});
      if(max(abs(uv.x),abs(uv.y))<1.35){float angle=atan(uv.y,uv.x+.000001);
      float edge=1.0+.045*sin(angle*3.0+${f(spot.seed)})+.025*sin(angle*7.0-${f(spot.seed)})+.018*sin(p.x*5.0+p.y*3.0);
      float radius=pow(pow(abs(uv.x),2.8)+pow(abs(uv.y),2.8),1.0/2.8)/edge;
      float worn=1.0-smoothstep(.84,1.12,radius);coverage=max(coverage,worn);
      float rut=exp(-pow((abs(p.x)-.44)/.15,2.0))*(1.0-smoothstep(1.2,1.75,abs(p.y+.15)));
      tireWear=max(tireWear,rut*worn);
      }
    }`).join('\n')}
    return vec2(coverage,tireWear);
  }`;
}
