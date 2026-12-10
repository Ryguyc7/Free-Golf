import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createPlayerAvatar, PLAYER_AVATAR_HEIGHT } from '../src/player-avatar.js';
import { createClubRig } from '../src/club-rig.js';
import { EYE_HEIGHT } from '../src/club-pose.js';
import { CLUBS } from '../src/physics.js';

function setup(){
  const scene=new THREE.Scene(),player=new THREE.Group(),camera=new THREE.PerspectiveCamera();
  scene.add(player);player.add(camera);camera.position.y=EYE_HEIGHT;
  const material=new THREE.MeshStandardMaterial(),materials={metal:material,dark:material,shaft:material,rubber:material};
  const avatar=createPlayerAvatar(player);return {scene,player,camera,materials,avatar};
}

test('customization does not create an unused held-club copy when showing the complete bag',()=>{
  const {scene,camera,materials,avatar}=setup(),rig=createClubRig(CLUBS.driver,materials);
  scene.attach(camera);camera.position.set(0,2,-3);
  avatar.update({camera,rig,clubVisible:false,showWorldClub:false,clubId:null,dt:1/60,moving:false});
  assert.equal(avatar.worldClubs.visible,false);assert.equal(avatar.worldClubs.children.length,0);
  for(const copy of avatar.bag.clubs.values())assert.equal(copy.visible,true);
  // Ball-follow still gets the ordinary held club afterwards.
  avatar.update({camera,rig,clubVisible:false});assert.equal(avatar.worldClubs.children.length,1);
});

test('the standing camera is aligned with the compact golfer eyes',()=>{
  const {player,camera,avatar}=setup();player.updateMatrixWorld(true);
  const eye=avatar.character.parts.head.localToWorld(new THREE.Vector3(0,.035,0));
  assert.ok(Math.abs(camera.getWorldPosition(new THREE.Vector3()).y-eye.y)<.002);
  assert.ok(EYE_HEIGHT<PLAYER_AVATAR_HEIGHT&&EYE_HEIGHT>PLAYER_AVATAR_HEIGHT*.8);
});

test('shorter legs lower the hips while preserving the previous head and torso scale',()=>{
  const {player,avatar}=setup();player.updateMatrixWorld(true);
  const hip=avatar.character.parts.body.skeleton.bones[30].getWorldPosition(new THREE.Vector3());
  assert.ok(hip.y>.40&&hip.y<.45,'hips sit about 20 percent lower than the previous 0.53 m stance');
  const headRadius=avatar.character.parts.head.geometry.parameters.radius*avatar.body.scale.y;
  assert.ok(headRadius>.244&&headRadius<.245,'shortening the legs does not enlarge or shrink the head');
  const spine=avatar.character.parts.body.skeleton.bones;
  const pelvis=spine[0].getWorldPosition(new THREE.Vector3()),neck=spine[8].getWorldPosition(new THREE.Vector3());
  assert.ok(neck.distanceTo(pelvis)>.43&&neck.distanceTo(pelvis)<.45,'the upper body keeps its previous length');
});

test('the golfer casts shadows in first person and becomes visible when the camera moves away',()=>{
  const {scene,player,camera,materials,avatar}=setup(),rig=createClubRig(CLUBS.driver,materials);player.add(rig.root);
  avatar.update({camera,rig});
  const skin=avatar.body.getObjectByName('Stick body');
  assert.equal(skin.visible,true);assert.equal(skin.castShadow,true);
  assert.equal(skin.material.colorWrite,false);assert.equal(skin.material.depthWrite,false);
  scene.attach(camera);camera.position.set(0,15,6);avatar.update({camera,rig,clubVisible:false});
  assert.equal(skin.material.colorWrite,true);assert.equal(skin.material.depthWrite,true);
  assert.equal(avatar.worldClubs.visible,true);
  const copy=avatar.worldClubs.children[0];assert.ok(copy&&copy.visible);
  assert.ok(copy.position.equals(rig.root.position));
  player.add(camera);camera.position.set(0,EYE_HEIGHT,0);avatar.update({camera,rig});
  assert.equal(skin.material.colorWrite,false);assert.equal(avatar.worldClubs.visible,false);
});

test('the golfer keeps its grounded body and has no rendered hands',()=>{
  const {player,camera,materials,avatar}=setup(),rig=createClubRig(CLUBS.driver,materials);player.add(rig.root);
  avatar.update({camera,rig});
  const head=avatar.character.parts.head;head.geometry.computeBoundingBox();
  const bounds=new THREE.Box3().setFromObject(avatar.character.parts.body).union(head.geometry.boundingBox.clone().applyMatrix4(head.matrixWorld));
  assert.ok(bounds.max.y<=PLAYER_AVATAR_HEIGHT+.005);assert.ok(bounds.max.y>PLAYER_AVATAR_HEIGHT-.02);
  for(const label of ['Left','Right']){
    assert.equal(avatar.body.getObjectByName(`${label} hand`),undefined);
    assert.equal(player.getObjectByName(`${label} gripping hand`),undefined);
    assert.equal(player.getObjectByName(`${label} first-person hand`),undefined);
  }
});

test('the externally visible club keeps the source pose through transformed club parents',()=>{
  const {scene,player,camera,materials,avatar}=setup(),holder=new THREE.Group();player.add(holder);
  const rig=createClubRig(CLUBS.wedge,materials);holder.add(rig.root);
  player.position.set(4,1,-3);player.rotation.y=.8;
  holder.position.set(.1,.2,-.15);holder.rotation.set(.1,.2,-.15);
  scene.attach(camera);camera.position.set(7,5,4);
  for(let i=0;i<60;i++){
    rig.root.rotation.set(Math.sin(i*.1)*.3,i*.04,Math.cos(i*.1)*.4);
    avatar.update({camera,rig,clubVisible:false});
    const copy=avatar.worldClubs.children[0];
    const sourceGrip=rig.grip.getWorldPosition(new THREE.Vector3());
    const visibleGrip=copy.children[rig.root.children.indexOf(rig.grip)].getWorldPosition(new THREE.Vector3());
    assert.ok(sourceGrip.distanceTo(visibleGrip)<1e-8);
  }
});

test('an observer avatar stays visible even when the other player camera is close',()=>{
  const player=new THREE.Group(),camera=new THREE.PerspectiveCamera();player.add(camera);camera.position.y=EYE_HEIGHT;
  const avatar=createPlayerAvatar(player,{isLocal:false}),material=new THREE.MeshStandardMaterial();
  const rig=createClubRig(CLUBS.putter,{metal:material,dark:material,shaft:material,rubber:material});player.add(rig.root);
  avatar.update({camera,rig});assert.equal(avatar.external,true);
  assert.equal(avatar.body.getObjectByName('Stick body').material.colorWrite,true);
});

test('a face selected after starting with no features remains hidden in first person',()=>{
  const scene=new THREE.Scene(),player=new THREE.Group(),camera=new THREE.PerspectiveCamera();scene.add(player);player.add(camera);camera.position.y=EYE_HEIGHT;
  const storage={getItem:()=>JSON.stringify({eyes:'none',mouth:'none'})};
  const avatar=createPlayerAvatar(player,{storage}),material=new THREE.MeshStandardMaterial();
  const rig=createClubRig(CLUBS.driver,{metal:material,dark:material,shaft:material,rubber:material});player.add(rig.root);
  avatar.styling.apply({...avatar.styling.style,eyes:'stars',mouth:'laugh'});avatar.update({camera,rig});
  for(const ink of Object.values(avatar.character.face.materials))assert.equal(ink.colorWrite,false);
  scene.attach(camera);camera.position.set(0,2,-4);avatar.update({camera,rig});
  for(const ink of Object.values(avatar.character.face.materials)){assert.equal(ink.colorWrite,true);assert.equal(ink.depthWrite,false);}
});

test('the golfer knees bend toward the club and both ankles remain planted',()=>{
  const {player,camera,materials,avatar}=setup(),rig=createClubRig(CLUBS.driver,materials);player.add(rig.root);
  const skin=avatar.character.parts.body;
  for(const yaw of [0,.7,Math.PI]){
    player.rotation.y=yaw;avatar.update({camera,rig});
    const forward=new THREE.Vector3(0,0,-1).transformDirection(player.matrixWorld);
    for(const [hip,knee,ankle] of [[30,36,41],[42,48,53]]){
      const h=skin.skeleton.bones[hip].getWorldPosition(new THREE.Vector3());
      const k=skin.skeleton.bones[knee].getWorldPosition(new THREE.Vector3());
      const a=skin.skeleton.bones[ankle].getWorldPosition(new THREE.Vector3());
      const bend=k.clone().sub(h).dot(forward);
      assert.ok(bend>.02&&bend<.04,'knee has a slight forward bend at every heading');
      assert.ok(Math.abs(a.x-h.x)<.04,'ankle stays close beneath its hip');
      assert.ok(a.clone().sub(h).dot(forward)<.025,'ankle stays beneath the stance');
    }
    const position=skin.geometry.attributes.position,point=new THREE.Vector3();
    let kneeDepth=0,count=0,lowest=Infinity;
    for(let i=0;i<position.count;i++){
      point.fromBufferAttribute(position,i);const restY=point.y;
      skin.applyBoneTransform(i,point);lowest=Math.min(lowest,point.y);
      if(restY>.23&&restY<.39){kneeDepth+=point.z;count++;}
    }
    assert.ok(kneeDepth/count<-.007&&kneeDepth/count>-.026,'the visible legs have a small forward knee bend');
    assert.ok(Math.abs(lowest*avatar.body.scale.y+avatar.body.position.y)<.002,'shortened feet stay on the ground');
  }
});

test('the standing leg surface remains round through the ankle without pinched rings',()=>{
  const {avatar}=setup(),body=avatar.character.parts.body,point=new THREE.Vector3();
  avatar.character.updateLocomotion(1/60,{grounded:true});
  for(const leg of body.geometry.userData.legRanges){
    let samples=0;
    for(const ring of leg.rings){
      const vertices=ring.map(index=>body.getVertexPosition(index,new THREE.Vector3()));
      const centre=vertices.reduce((sum,v)=>sum.add(v),new THREE.Vector3()).divideScalar(vertices.length);
      if(centre.y<.015||centre.y>.26)continue;
      const radii=vertices.map(v=>Math.hypot(v.x-centre.x,v.z-centre.z));
      assert.ok(Math.max(...radii)-Math.min(...radii)<.00001,'ankle cross-sections remain round after applying the standing bones');
      assert.ok(Math.max(...vertices.map(v=>v.y))-Math.min(...vertices.map(v=>v.y))<.00001,'the rest pose does not fold rings into a crease');
      samples++;
    }
    assert.ok(samples>15,'check the foot transition and exposed lower leg');
  }
});

test('the exposed calves do not bow backwards between the shorts and ankles',()=>{
  const {avatar}=setup(),body=avatar.character.parts.body;
  avatar.character.updateLocomotion(1/60,{grounded:true});
  for(const leg of body.geometry.userData.legRanges){
    const centres=leg.rings.map(ring=>ring.reduce((sum,index)=>sum.add(body.getVertexPosition(index,new THREE.Vector3())),new THREE.Vector3()).divideScalar(ring.length))
      .filter(point=>point.y>.06&&point.y<.20);
    assert.ok(centres.length>8);
    const first=centres[0],last=centres.at(-1);
    for(const centre of centres){
      const t=(centre.y-first.y)/(last.y-first.y),depth=THREE.MathUtils.lerp(first.z,last.z,t);
      assert.ok(Math.abs(centre.z-depth)<.0001,'the calf centreline stays straight instead of curling back');
      assert.ok(centre.z<=0,'the leg never leans behind the golfer');
    }
  }
});

test('the resting knee has a subtle forward bend without a sharp hinge',()=>{
  const {avatar}=setup(),body=avatar.character.parts.body;
  avatar.character.updateLocomotion(1/60,{grounded:true});
  for(const leg of body.geometry.userData.legRanges){
    const centres=leg.rings.map(ring=>ring.reduce((sum,index)=>sum.add(body.getVertexPosition(index,new THREE.Vector3())),new THREE.Vector3()).divideScalar(ring.length));
    const knee=centres.filter(point=>point.y>.23&&point.y<.29);
    assert.ok(knee.length>3);
    const depth=Math.min(...knee.map(point=>point.z));
    assert.ok(depth<-.015&&depth>-.022,'the knee sits only a little forward of the hip');
    for(let i=1;i<centres.length;i++)assert.ok(Math.abs(centres[i].z-centres[i-1].z)<.002,'the silhouette has a smooth knee transition');
  }
});

test('the golfer has no arms, sealed shoulders and keeps the floating club pose',()=>{
  const {player,camera,materials,avatar}=setup(),skin=avatar.character.parts.body;
  const positions=skin.geometry.attributes.position,edges=new Map();
  for(let i=0;i<positions.count;i++)if(positions.getY(i)>.7){
    assert.ok(Math.abs(positions.getX(i))<.13,'upper body has no protruding arm geometry');
  }
  const indices=skin.geometry.index.array;
  for(let i=0;i<indices.length;i+=3)for(let j=0;j<3;j++){
    const a=indices[i+j],b=indices[i+(j+1)%3],key=a<b?`${a},${b}`:`${b},${a}`;
    edges.set(key,(edges.get(key)??0)+1);
  }
  assert.ok([...edges.values()].every(n=>n%2===0),'body has no open shoulder edges in rendering or shadows');
  for(const profile of Object.values(CLUBS)){
    const rig=createClubRig(profile,materials);player.add(rig.root);
    rig.root.position.set(.1,.1,-.7);rig.root.rotation.set(.15,.3,-.4);
    const before=rig.grip.getWorldPosition(new THREE.Vector3());
    avatar.update({camera,rig,clubVisible:false});
    assert.ok(before.distanceTo(rig.grip.getWorldPosition(new THREE.Vector3()))<1e-8);
    rig.root.removeFromParent();
  }
});

test('legs animate from actual displacement, stay near the floor and stop while the player is blocked',()=>{
  const {player,camera,materials,avatar}=setup(),rig=createClubRig(CLUBS.driver,materials);player.add(rig.root);
  const skin=avatar.character.parts.body,positions=skin.geometry.attributes.position,point=new THREE.Vector3();
  const update=()=>avatar.update({camera,rig,dt:1/60});
  update();
  for(let i=0;i<60;i++)update();
  assert.equal(avatar.character.gait.phase,0,'no movement means no stepping');
  let highest=0,lowest=Infinity;
  for(let frame=0;frame<120;frame++){
    player.position.z-=3/60;update();
    highest=Math.max(highest,...avatar.character.gait.legs.map(leg=>leg.lift));
    for(let i=0;i<positions.count;i++)if(positions.getY(i)<.13){
      point.fromBufferAttribute(positions,i);skin.applyBoneTransform(i,point);
      lowest=Math.min(lowest,point.y*avatar.body.scale.y+avatar.body.position.y);
    }
  }
  assert.ok(highest>.03&&highest<.055);assert.ok(lowest>-.006,'the sole does not visibly sink through the ground');
  for(let i=0;i<120;i++)update();
  assert.equal(avatar.character.gait.phase,0);
  player.position.z-=100;update();
  assert.equal(avatar.character.gait.phase,0,'a teleport does not trigger a walking cycle');
});

test('walking preserves each leg segment length and the head follows the small body hop',()=>{
  const {player,camera,materials,avatar}=setup(),rig=createClubRig(CLUBS.driver,materials);player.add(rig.root);
  const skin=avatar.character.parts.body,head=avatar.character.parts.head,restY=head.position.y;
  avatar.update({camera,rig,dt:1/60});let peak=0;
  for(let i=0;i<90;i++){
    player.position.z-=3/60;avatar.update({camera,rig,dt:1/60});
    for(const bone of skin.skeleton.bones.slice(30,54))assert.ok(Math.abs(bone.scale.y-1)<1e-7,'walking never stretches the calf or thigh segments');
    const lift=(head.position.y-restY)*avatar.body.scale.y;
    assert.ok(Math.abs(lift-avatar.character.gait.bob)<1e-7,'the head and torso share the hop');peak=Math.max(peak,lift);
  }
  assert.ok(peak>.02&&peak<.024);
});
