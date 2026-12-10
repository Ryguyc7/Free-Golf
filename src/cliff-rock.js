const smooth=(a,b,value)=>{const t=Math.max(0,Math.min(1,(value-a)/(b-a)));return t*t*(3-2*t);};
const phase=pond=>pond.x*.173+pond.z*.237;

// Rounded outcrops interrupt the outline without sharp teeth. The middle of
// the pond, including a protected green island, retains its original shape.
export function pondCliffRadius(x,z,pond){
  const u=(x-pond.x)/pond.rx,v=(z-pond.z)/pond.rz,r=Math.hypot(u,v),a=Math.atan2(v,u),p=phase(pond);
  const offset=(Math.sin(a*3+p)*.95+Math.sin(a*5-p*1.7)*.45+Math.sin(a*11+p*.6)*.15)*(pond.rockiness??1);
  return r+offset/Math.min(pond.rx,pond.rz)*smooth(.76,.94,r);
}

const mod=(x,n)=>x-Math.floor(x/n)*n;
const permute=x=>mod((x*34+1)*x,289);
const blockHash=(x,z,seed)=>permute(mod(x,289)+permute(mod(z+seed,289)))/289;
const rounded=(a,b,value)=>{const t=Math.max(0,Math.min(1,(value-a)/(b-a)));return t*t*t*(t*(t*6-15)+10);};

// Staggered, jittered cells make broad stone slabs, rather than a tiled grid.
// A periodic horizontal coordinate closes the rockwork around the pond.
export function rockBlockCell(u,v,columns=0,seed=0){
  let first=Infinity,second=Infinity,tone=0,face=0;
  const column=Math.floor(u),row=Math.floor(v);
  for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){
    const x=column+dx,z=row+dz,key=columns?mod(x,columns):x;
    const px=x+.5+(blockHash(key,z,seed)-.5)*.98;
    const pz=z+.5+(blockHash(key,z,seed+73)-.5)*.94;
    const du=u-px,dv=v-pz,distance=du*du+dv*dv;
    if(distance<first){
      second=first;first=distance;tone=blockHash(key,z,seed+137);
      face=du*.10+dv*.055;
    }else if(distance<second)second=distance;
  }
  const bevel=rounded(.02,.38,Math.sqrt(second)-Math.sqrt(first));
  return {bevel,tone,face,relief:bevel*(.55+tone*.65+face)-.30};
}

const rockLayouts=new WeakMap();
const rockFaceHeight=(x,z,pond)=>(smooth(.76,1.35,pondCliffRadius(x,z,pond))-.5)*14;
function faceGradient(x,z,pond){
  const e=.04;
  return {gradeX:(rockFaceHeight(x+e,z,pond)-rockFaceHeight(x-e,z,pond))/(2*e),
    gradeZ:(rockFaceHeight(x,z+e,pond)-rockFaceHeight(x,z-e,pond))/(2*e)};
}
export function pondRockLayout(pond){
  if(rockLayouts.has(pond))return rockLayouts.get(pond);
  let state=(Math.round(pond.x*271+pond.z*919+pond.rx*1613+pond.rz*3571)^0x6bd71a93)>>>0;
  const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
  const sites=[];
  // Variable-distance darts make uneven clusters, with no rows or angular
  // segments wrapped around the pond. Smaller pieces grow beside some slabs.
  for(let attempt=0;attempt<900;attempt++){
    const u=(random()*2-1)*1.65,v=(random()*2-1)*1.65,r=Math.hypot(u,v);
    if(r<.60||r>1.65)continue;
    const x=pond.x+u*pond.rx,z=pond.z+v*pond.rz,y=rockFaceHeight(x,z,pond),spacing=1.9+random()*4.4;
    if(sites.some(site=>Math.hypot(site.x-x,site.y-y,site.z-z)<(spacing+site.spacing)*.5))continue;
    const angle=random()*Math.PI*2;
    sites.push({x,y,z,...faceGradient(x,z,pond),spacing,weight:(random()-.35)*spacing*.6,tone:random(),height:.35+random()*1.1,
      bevel:.35+random()*.6,slopeX:Math.cos(angle)*(.035+random()*.06),slopeZ:Math.sin(angle)*(.035+random()*.06)});
  }
  const slabs=sites.slice();
  for(const site of slabs){
    if(random()>.28)continue;
    const angle=random()*Math.PI*2,distance=1.3+random()*1.1;
    const x=site.x+Math.cos(angle)*distance,z=site.z+Math.sin(angle)*distance;
    sites.push({...site,x,y:rockFaceHeight(x,z,pond),z,...faceGradient(x,z,pond),
      spacing:1.2,weight:-1.2,tone:random(),height:.25+random()*.55,bevel:.3+random()*.3});
  }
  rockLayouts.set(pond,sites);return sites;
}

export function pondRockBlocks(x,z,pond){
  const sites=pondRockLayout(pond),y=rockFaceHeight(x,z,pond);let first=Infinity,second=Infinity,third=Infinity,nearest=null,next=null,last=null;
  for(const site of sites){
    const distance=(x-site.x)**2+(y-site.y)**2+(z-site.z)**2-site.weight;
    if(distance<first){third=second;last=next;second=first;next=nearest;first=distance;nearest=site;}
    else if(distance<second){third=second;last=next;second=distance;next=site;}
    else if(distance<third){third=distance;last=site;}
  }
  const separation=Math.hypot(nearest.x-next.x,nearest.y-next.y,nearest.z-next.z);
  const edge=(second-first)/(2*separation),bevel=rounded(0,nearest.bevel,edge);
  let plane=0,tone=0,total=0;
  for(const [site,distance] of [[nearest,first],[next,second],[last,third]]){
    const weight=Math.exp(-(distance-first)/2.8),dx=x-site.x,dz=z-site.z;
    // Replace the curved bank profile with broad tilted rock planes. Only the
    // narrow joins blend: the face interiors do not swell like rounded pillows.
    const height=site.y+dx*(site.gradeX+site.slopeX)+dz*(site.gradeZ+site.slopeZ)+(site.height-.5)*1.4;
    plane+=height*weight;tone+=site.tone*weight;total+=weight;
  }
  return {bevel,tone:tone/total,face:0,relief:Math.max(-2.8,Math.min(2.8,plane/total-y))};
}

// CPU collision heights and the material use the same seeded world-space rock
// layout. Bake it once; rendering needs four filtered texels, not a site search.
const rockFields=new WeakMap();
export function createPondRockField(pond,step=.25){
  if(rockFields.get(pond)?.step===step)return rockFields.get(pond);
  const minX=Math.floor((pond.x-pond.rx*1.6-2)/step)*step,minZ=Math.floor((pond.z-pond.rz*1.6-2)/step)*step;
  const columns=Math.ceil((pond.x+pond.rx*1.6+2-minX)/step),rows=Math.ceil((pond.z+pond.rz*1.6+2-minZ)/step);
  const stride=columns+1,data=new Float32Array(stride*(rows+1)*4);
  for(let row=0;row<=rows;row++)for(let col=0;col<=columns;col++){
    const x=minX+col*step,z=minZ+row*step,index=(row*stride+col)*4;
    if(Math.hypot((x-pond.x)/pond.rx,(z-pond.z)/pond.rz)>1.55){data[index]=1;continue;}
    const rock=pondRockBlocks(x,z,pond);data.set([rock.bevel,rock.tone,rock.face,rock.relief],index);
  }
  // Filter before sampling into the terrain mesh. Filtering only afterwards
  // leaves a staircase along narrow joints that fell between height vertices.
  const weights=[1,4,6,4,1],work=new Float32Array(data.length),filtered=new Float32Array(data.length);
  let input=data;
  for(let pass=0;pass<2;pass++){
    for(let row=0;row<=rows;row++)for(let col=0;col<=columns;col++)for(let channel=0;channel<4;channel++){
      let sum=0;
      for(let k=-2;k<=2;k++)sum+=input[(row*stride+Math.max(0,Math.min(columns,col+k)))*4+channel]*weights[k+2];
      work[(row*stride+col)*4+channel]=sum/16;
    }
    for(let row=0;row<=rows;row++)for(let col=0;col<=columns;col++)for(let channel=0;channel<4;channel++){
      let sum=0;
      for(let k=-2;k<=2;k++)sum+=work[(Math.max(0,Math.min(rows,row+k))*stride+col)*4+channel]*weights[k+2];
      filtered[(row*stride+col)*4+channel]=sum/16;
    }
    input=filtered;
  }
  // Restore readable joints after filtering, without bringing the aliased raw
  // texels back. Shallow joints still merge some stones into larger masses.
  for(let i=0;i<filtered.length;i+=4)filtered[i]=smooth(.50,.97,filtered[i]);
  const field={minX,minZ,columns,rows,stride,step,data:filtered};rockFields.set(pond,field);return field;
}

export function samplePondRockField(x,z,pond){
  const f=createPondRockField(pond),gx=Math.max(0,Math.min(f.columns-1e-7,(x-f.minX)/f.step)),gz=Math.max(0,Math.min(f.rows-1e-7,(z-f.minZ)/f.step));
  const col=Math.floor(gx),row=Math.floor(gz),u=gx-col,v=gz-row,i=(row*f.stride+col)*4;
  const values=[];
  for(let channel=0;channel<4;channel++){
    const a=f.data[i+channel],b=f.data[i+4+channel],c=f.data[i+f.stride*4+channel],d=f.data[i+(f.stride+1)*4+channel];
    values.push((a+(b-a)*u)*(1-v)+(c+(d-c)*u)*v);
  }
  return {bevel:values[0],tone:values[1],face:values[2],relief:values[3]};
}

export function pondRockRelief(x,z,pond,radius,rise=14){
  const bank=smooth(.82,.98,radius)*(1-smooth(1.22,1.35,radius));
  if(!bank)return 0;
  const blocks=samplePondRockField(x,z,pond);
  // Relief belongs to the shared bank mesh, rather than separate boulders
  // poking through its face. Keep the existing smooth cap and waterline fades.
  return blocks.relief*1.7*(rise/14)*bank*(pond.rockiness??1);
}

export function pondCliffRadiusGLSL(point,pond){
  const n=value=>Number(value).toFixed(6),p=phase(pond);
  return `rockyPondRadius((${point}-vec2(${n(pond.x)},${n(pond.z)}))/vec2(${n(pond.rx)},${n(pond.rz)}),${n(p)},${n((pond.rockiness??1)/Math.min(pond.rx,pond.rz))})`;
}

export const POND_ROCK_GLSL=`
#ifndef POND_ROCK_RADIUS
#define POND_ROCK_RADIUS
float rockyPondRadius(vec2 q,float phase,float scale){
  float radius=length(q),angle=atan(q.y,q.x);
  float offset=sin(angle*3.0+phase)*.95+sin(angle*5.0-phase*1.7)*.45+sin(angle*11.0+phase*.6)*.15;
  return radius+offset*scale*smoothstep(.76,.94,radius);
}
float rockBlockPermute(float x){return mod((x*34.0+1.0)*x,289.0);}
float rockBlockHash(vec2 p,float seed){return rockBlockPermute(mod(p.x,289.0)+rockBlockPermute(mod(p.y+seed,289.0)))/289.0;}
vec4 rockBlockCell(vec2 p,float columns,float seed){
  vec2 cell=floor(p);float first=1e10,second=1e10,tone=0.0,face=0.0;
  for(int z=-1;z<=1;z++)for(int x=-1;x<=1;x++){
    vec2 key=cell+vec2(float(x),float(z)),lookup=vec2(columns>0.0?mod(key.x,columns):key.x,key.y);
    vec2 centre=key+.5+(vec2(rockBlockHash(lookup,seed),rockBlockHash(lookup,seed+73.0))-.5)*vec2(.98,.94);
    vec2 delta=p-centre;float distance=dot(delta,delta);
    if(distance<first){second=first;first=distance;tone=rockBlockHash(lookup,seed+137.0);face=delta.x*.10+delta.y*.055;}
    else if(distance<second)second=distance;
  }
  float t=clamp((sqrt(second)-sqrt(first)-.02)/.36,0.0,1.0);
  float bevel=t*t*t*(t*(t*6.0-15.0)+10.0);
  return vec4(bevel,tone,face,bevel*(.55+tone*.65+face)-.30);
}
#endif
`;
