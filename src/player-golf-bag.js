import * as THREE from 'three';
import { CLUBS, CLUB_ORDER } from './physics.js';
import { createClubRig, clubShaftDirection } from './club-rig.js';
import { createClubMaterials } from './club-materials.js';
import { createPlayerBagStrap } from './player-bag-strap.js';
import { PLAYER_LEG_HEIGHT_LOSS } from './player-proportions.js';

// Separate mouth slots and staggered heads leave room for individual rattling.
// Each club pivots at its own slot, so shafts cannot rock through the bag rim.
const slots=[[-.065,-.025],[.065,-.025],[-.065,.032],[.065,.032],[-.065,.089],[.065,.089]];
const packing={driver:[0,.29,0],hockey:[1,.31,3],putter:[2,.19,1],wedge:[3,.24,5],iron5:[5,.13,5],iron7:[4,.13,0]};
export const PLAYER_BAG_HEIGHT=.55;
const bagProfile=[[0,0],[.085,0],[.122,.012],[.147,.035],[.163,.075],[.173,.14],[.173,.22],
  [.167,.30],[.157,.38],[.148,.45],[.148,.50],[.152,PLAYER_BAG_HEIGHT]];
const canvasColor=new THREE.Color('#9d6b47'),baseColor=new THREE.Color('#4b5c46');

function bagSurface(angle,y,offset=0){
  let row=1;while(row<bagProfile.length-2&&y>bagProfile[row+1][1])row++;
  const [ar,ay]=bagProfile[row],[br,by]=bagProfile[row+1];
  const r=THREE.MathUtils.lerp(ar,br,THREE.MathUtils.clamp((y-ay)/(by-ay),0,1));
  const soft=Math.sin(Math.PI*y/PLAYER_BAG_HEIGHT),fold=(Math.sin(angle*3+.5)*.022+Math.cos(angle*5-1)*.009)*soft;
  return new THREE.Vector3(Math.sin(angle)*(r*(1+fold)+offset),y+Math.sin(angle*2+.4)*.006*(y/PLAYER_BAG_HEIGHT)**3,Math.cos(angle)*(r*(.95+fold)+offset));
}

function addBagDetails(root){
  const seamMaterial=new THREE.MeshStandardMaterial({color:'#b18b61',roughness:1});
  const pocketMaterial=new THREE.MeshStandardMaterial({color:'#885c3f',roughness:1});
  const zipMaterial=new THREE.MeshStandardMaterial({color:'#594832',roughness:.95});
  const add=(name,geometry,material)=>{const mesh=new THREE.Mesh(geometry,material);mesh.name=name;root.add(mesh);return mesh;};
  const line=(name,points,material=seamMaterial,radius=.0017,closed=false)=>
    add(name,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points,closed),closed?64:24,radius,5,closed),material);
  line('Reinforced base seam',Array.from({length:48},(_,i)=>bagSurface(i/48*Math.PI*2,.14,.002)),seamMaterial,.0022,true);
  for(const side of [-1,1])line('Canvas side seam',Array.from({length:15},(_,i)=>bagSurface(side*1.06,.15+i/14*.36,.0018)));

  // A soft pocket follows the curved canvas instead of floating on a flat
  // backing plate. Its rear half sinks into the bag and the edges stay close.
  const pocketPoint=(x,y)=>{
    const surface=bagSurface(0,y),angle=Math.asin(THREE.MathUtils.clamp(x/(surface.z/.95),-.99,.99));
    const point=bagSurface(angle,y);point.x=x;return point;
  };
  const pocket=new THREE.SphereGeometry(1,24,16),p=pocket.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i)*.087,y=.29+p.getY(i)*.09,depth=p.getZ(i)*.018;
    const point=pocketPoint(x,y);p.setXYZ(i,x,point.y,point.z+.0025+depth);
  }
  pocket.computeVertexNormals();add('Soft accessories pocket',pocket,pocketMaterial);
  const pocketFront=(x,y)=>{
    const point=pocketPoint(x,y);point.z+=.0045+.018*Math.sqrt(Math.max(0,1-(x/.087)**2-((y-.29)/.09)**2));return point;
  };
  line('Pocket zipper seam',Array.from({length:17},(_,i)=>pocketFront((i/16-.5)*.13,.324)),zipMaterial,.002);
  const pull=add('Pocket zipper pull',new THREE.TorusGeometry(.006,.0018,5,12),seamMaterial);
  pull.position.copy(pocketFront(.057,.316));pull.position.z+=.002;
}

function softBagBody(interior=false){
  // A gathered neck and plump lower half give the canvas a soft sack shape.
  const geometry=new THREE.LatheGeometry(bagProfile.map(([r,y])=>new THREE.Vector2(interior?Math.max(0,r-.012):r,interior?Math.max(.024,y):y)),24);
  const positions=geometry.attributes.position,colors=[];
  for(let i=0;i<positions.count;i++){
    const x=positions.getX(i),y=positions.getY(i),z=positions.getZ(i),angle=Math.atan2(x,z);
    const soft=Math.sin(Math.PI*y/PLAYER_BAG_HEIGHT);
    const fold=(Math.sin(angle*3+.5)*.022+Math.cos(angle*5-1)*.009)*soft;
    positions.setXYZ(i,x*(1+fold),y+Math.sin(angle*2+.4)*.006*(y/PLAYER_BAG_HEIGHT)**3,z*(.95+fold));
    const shade=interior ? .045+.955*(y/PLAYER_BAG_HEIGHT)**2.5 : 1-.055*soft+.025*Math.sin(angle*3+.5)*soft;
    colors.push(shade,shade,shade);
  }
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geometry.computeVertexNormals();
  if(interior)return geometry;
  // Keep the lower panel integral to the shell: a crisp fabric join with no
  // overlapping sleeve to flicker, clip or change the bag's rounded shape.
  const shell=geometry.toNonIndexed(),points=shell.attributes.position,shades=shell.attributes.color;
  for(let i=0;i<points.count;i+=3){
    const color=(points.getY(i)+points.getY(i+1)+points.getY(i+2))/3<.14?baseColor:canvasColor;
    for(let j=0;j<3;j++){const shade=shades.getX(i+j);shades.setXYZ(i+j,color.r*shade,color.g*shade,color.b*shade);}
  }
  geometry.dispose();return shell;
}

function softBagCuff(){
  const geometry=new THREE.TorusGeometry(.152,.019,8,24),positions=geometry.attributes.position;
  geometry.rotateX(Math.PI/2);
  for(let i=0;i<positions.count;i++){
    const x=positions.getX(i),z=positions.getZ(i),angle=Math.atan2(x,z);
    positions.setXYZ(i,x,positions.getY(i)+Math.sin(angle*2+.4)*.006,z*.95);
  }
  geometry.computeVertexNormals();return geometry;
}

export function createPlayerGolfBag({clubRigs={},clubUnlocks=null,strapBody=null,strapSpace=null,strapSurfaces=[]}={}){
  const root=new THREE.Group();root.name='Carried golf bag';
  root.position.set(-.10,.27-PLAYER_LEG_HEIGHT_LOSS,.34);root.rotation.set(.14,0,-.20);
  // Keep the club opening at its established height while lifting the base.
  root.position.add(new THREE.Vector3(0,.68-PLAYER_BAG_HEIGHT,0).applyEuler(root.rotation));
  const fabric=new THREE.MeshStandardMaterial({color:'#ffffff',roughness:1,metalness:0,vertexColors:true});
  const trim=new THREE.MeshStandardMaterial({color:'#c5a279',roughness:1,metalness:0});
  const dark=new THREE.MeshStandardMaterial({color:'#493729',roughness:1,metalness:0});
  const mesh=(geometry,material,x=0,y=0,z=0)=>{
    const part=new THREE.Mesh(geometry,material);part.position.set(x,y,z);root.add(part);return part;
  };
  mesh(softBagBody(),fabric).name='Rounded bag body';
  // The lining includes the floor, leaving the mouth genuinely open. Its
  // baked depth shading stays dark even under the customization fill light.
  const lining=new THREE.MeshBasicMaterial({color:'#493729',vertexColors:true,side:THREE.BackSide});
  mesh(softBagBody(true),lining).name='Bag lining';
  mesh(softBagCuff(),trim,0,PLAYER_BAG_HEIGHT).name='Soft folded bag rim';
  addBagDetails(root);
  const strap=createPlayerBagStrap(trim,{topHeight:PLAYER_BAG_HEIGHT-.08,bottomHeight:PLAYER_BAG_HEIGHT-.38,body:strapBody,space:strapSpace,surfaces:strapSurfaces});
  root.add(strap.mesh);strap.update(root);

  const fallback=createClubMaterials();
  const privateMaterials=new Map(),clubs=new Map(),packed=[];
  const down=new THREE.Vector3(),atMouth=new THREE.Vector3(),twistRotation=new THREE.Quaternion();
  let previousSpeed=0,previousTurn=0;
  const spring=(state,key,target,dt,limit)=>{
    const velocity=`${key}Velocity`,steps=Math.ceil(dt*120),step=dt/steps;
    for(let i=0;i<steps;i++){
      state[velocity]+=((state.stiffness??150)*(target-state[key])-(state.damping??11)*state[velocity])*step;
      if(key==='leanX'||key==='leanZ')state[velocity]=THREE.MathUtils.clamp(state[velocity],-1.15,1.15);
      state[key]+=state[velocity]*step;
      if(Math.abs(state[key])>limit){state[key]=THREE.MathUtils.clamp(state[key],-limit,limit);state[velocity]*=-.15;}
    }
  };
  const place=state=>{
    down.set(state.direction.x+state.leanX,-1,state.direction.z+state.leanZ).normalize();
    // Transport the packed orientation through a small tilt. Re-solving an
    // almost 180-degree shaft flip every frame introduces unwanted head twist.
    state.copy.quaternion.setFromUnitVectors(state.restDown,down).multiply(state.restRotation);
    atMouth.copy(state.base).addScaledVector(state.axis,(state.exposed+state.slide)/.55);
    state.copy.position.copy(state.mouth).sub(atMouth.applyQuaternion(state.copy.quaternion).multiplyScalar(.55));
    state.copy.position.x+=state.driftX;state.copy.position.z+=state.driftZ;
  };
  for(const [index,id] of CLUB_ORDER.entries()){
    const source=clubRigs[id]??createClubRig(CLUBS[id],fallback),copy=source.root.clone(true);
    // Grips sit inside the bag, so their many small trim rings need no draws.
    copy.remove(copy.children[source.root.children.indexOf(source.grip)]);
    copy.traverse(part=>{
      if(!part.isMesh)return;
      const own=material=>{
        if(!privateMaterials.has(material))privateMaterials.set(material,material.clone());
        return privateMaterials.get(material);
      };
      part.material=Array.isArray(part.material)?part.material.map(own):own(part.material);
    });
    copy.name=`Bag club: ${CLUBS[id].name}`;copy.userData.clubId=id;
    copy.scale.setScalar(.55);
    // Anchor each real shaft at a slot in the opening, rather than guessing
    // where its head should sit. A small inward lean keeps its entire lower
    // section inside the bag; the bag itself leans away from the golfer's head.
    const [slot,exposed,twist]=packing[id],[x,z]=slots[slot],axis=clubShaftDirection(CLUBS[id]);
    const state={copy,index,axis,base:source.shaft.position.clone().addScaledVector(axis,-CLUBS[id].length*.5),
      mouth:new THREE.Vector3(x,PLAYER_BAG_HEIGHT,z),direction:new THREE.Vector3(-x*1.3,-1,-.10-(z-.032)*.9),
      exposed,twist:twist*Math.PI/4,leanX:0,leanZ:0,slide:0,driftX:0,driftZ:0,
      stiffness:[88,123,108,147,102,132][index],damping:[9.5,11,8.5,12,10,10.5][index],
      leanXVelocity:0,leanZVelocity:0,slideVelocity:0,driftXVelocity:0,driftZVelocity:0};
    state.restDown=state.direction.clone().normalize();
    state.restRotation=new THREE.Quaternion().setFromUnitVectors(axis,state.restDown)
      .premultiply(twistRotation.setFromAxisAngle(state.restDown,state.twist));
    packed.push(state);place(state);
    root.add(copy);clubs.set(id,copy);
  }
  root.traverse(part=>{if(part.isMesh)part.castShadow=part.receiveShadow=true;});
  const setHeldClub=id=>{
    for(const [clubId,copy] of clubs)copy.visible=clubId!==id&&(!clubUnlocks||clubUnlocks.has(clubId));
  };
  const restPosition=root.position.clone(),restRotation=root.rotation.clone();
  const restQuaternion=root.quaternion.clone(),carryPivot=new THREE.Vector3(0,PLAYER_BAG_HEIGHT-.04,.02);
  const carryAnchor=carryPivot.clone().applyQuaternion(restQuaternion).add(restPosition),pivotOffset=new THREE.Vector3();
  const carry={stiffness:150,damping:11,x:0,y:0,z:0,pitch:0,yaw:0,roll:0,xVelocity:0,yVelocity:0,zVelocity:0,pitchVelocity:0,yawVelocity:0,rollVelocity:0};
  const update=(dt,{gait,turnRate=0,verticalSpeed=0}={})=>{
    if(!(dt>0))return;
    dt=Math.min(dt,.05);
    const speed=Math.hypot(gait?.x??0,gait?.z??0),weight=Math.min(1,speed/3)*(1-(gait?.air??0));
    const phase=gait?.phase??0,step=Math.sin(phase)*weight;
    const motion=Math.min(1.35,speed/3)*(1-(gait?.air??0)*.6)+(gait?.air??0)*.2;
    const acceleration=THREE.MathUtils.clamp((speed-previousSpeed)/dt,-8,8),turnAcceleration=THREE.MathUtils.clamp((turnRate-previousTurn)/dt,-12,12);
    previousSpeed=speed;previousTurn=turnRate;
    // Swing from the carrying point near the shoulder, rather than barely
    // wobbling about the bottom. The bag has weight: footsteps, acceleration
    // and turns pull it behind the golfer before it gently catches up.
    spring(carry,'x',step*.016-turnRate*.003,dt,.025);
    spring(carry,'y',(gait?.bob??0)*1.15+Math.sin(phase*2-.5)*weight*.010-THREE.MathUtils.clamp(verticalSpeed*.006,-.02,.02),dt,.035);
    spring(carry,'z',Math.sin(phase*2)*weight*.010+acceleration*.001,dt,.022);
    spring(carry,'pitch',(gait?.z??0)*.009+Math.sin(phase*2)*weight*.022-acceleration*.0015,dt,.095);
    spring(carry,'yaw',THREE.MathUtils.clamp(-turnRate*.032-turnAcceleration*.002,-.11,.11),dt,.12);
    spring(carry,'roll',step*.060-(gait?.x??0)*.009,dt,.10);
    root.rotation.set(restRotation.x+carry.pitch,restRotation.y+carry.yaw,restRotation.z+carry.roll);
    pivotOffset.copy(carryPivot).applyQuaternion(root.quaternion);
    root.position.copy(carryAnchor).sub(pivotOffset);
    root.position.x+=carry.x;root.position.y+=carry.y;root.position.z+=carry.z;
    for(const state of packed){
      const offset=state.index*.87;
      // Different spring frequencies and footstep phases let clubs lag,
      // rebound and settle individually, rather than rotating one bundle.
      // Keep the opening anchor fixed; only the shaft's safe lean changes.
      const frequency=.82+state.index*.071;
      spring(state,'leanX',Math.sin(phase*frequency+offset)*motion*.050-turnRate*.004-turnAcceleration*.0007,dt,.075);
      spring(state,'leanZ',Math.sin(phase*(frequency+.19)+offset*1.4)*motion*.045-acceleration*.0015,dt,.070);
      spring(state,'slide',Math.sin(phase*2+offset)*motion*.008,dt,.012);
      spring(state,'driftX',Math.sin(phase*1.13+offset)*motion*.002,dt,.003);
      spring(state,'driftZ',Math.cos(phase*.97+offset)*motion*.002,dt,.003);
      place(state);
    }
    strap.update(root,gait?.bob??0);
  };
  setHeldClub('driver');
  return {root,clubs,get inventory(){return [...clubs.keys()].filter(id=>!clubUnlocks||clubUnlocks.has(id));},setHeldClub,update};
}
