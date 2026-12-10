import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { PLAYER_LEG_HEIGHT_LOSS } from '../src/player-proportions.js';
import { CLUBS, CLUB_ORDER } from '../src/physics.js';
import { createClubRig } from '../src/club-rig.js';
import { createPlayerAvatar } from '../src/player-avatar.js';
import { createPlayerGolfBag, PLAYER_BAG_HEIGHT } from '../src/player-golf-bag.js';
import { EYE_HEIGHT } from '../src/club-pose.js';
import { OBB } from 'three/addons/math/OBB.js';

function setup(){
  const player=new THREE.Group(),camera=new THREE.PerspectiveCamera();player.add(camera);camera.position.y=EYE_HEIGHT;
  const finish=new THREE.MeshStandardMaterial(),materials={metal:finish,dark:finish,shaft:finish,rubber:finish};
  const clubRigs=Object.fromEntries(CLUB_ORDER.map(id=>[id,createClubRig(CLUBS[id],materials)]));
  const owned=new Set(CLUB_ORDER.filter(id=>id!=='hockey'));
  const avatar=createPlayerAvatar(player,{clubRigs,clubUnlocks:owned});
  return {player,camera,clubRigs,owned,avatar};
}

test('the back bag holds owned clubs and swaps the active club out immediately',()=>{
  const {player,camera,clubRigs,owned,avatar}=setup();
  assert.equal(avatar.bag.root.parent,player);assert.ok(avatar.bag.root.position.z>avatar.body.position.z+.15);
  for(const clubId of owned){
    avatar.update({camera,rig:clubRigs[clubId],clubId});
    for(const [id,copy] of avatar.bag.clubs)assert.equal(copy.visible,owned.has(id)&&id!==clubId);
  }
  owned.add('hockey');avatar.update({camera,rig:clubRigs.driver,clubId:'driver'});
  assert.equal(avatar.bag.clubs.get('hockey').visible,true);
  avatar.update({camera,rig:clubRigs.hockey,clubId:'hockey'});
  assert.equal(avatar.bag.clubs.get('hockey').visible,false);
  assert.equal(avatar.bag.clubs.get('driver').visible,true);
});

test('the bag follows the player, casts shadows and never hides the held club material',()=>{
  const {player,camera,clubRigs,avatar}=setup(),rig=clubRigs.driver;
  const sourceMaterial=rig.head.children.find(part=>part.isMesh).material;
  const before=rig.root.matrix.clone();
  player.position.set(8,2,-5);player.rotation.y=1.2;
  avatar.update({camera,rig,clubId:'driver'});
  avatar.bag.root.traverse(part=>{
    if(!part.isMesh)return;
    assert.equal(part.castShadow,true);
    assert.equal(part.material.colorWrite,false);
    assert.notEqual(part.material,sourceMaterial);
  });
  assert.equal(sourceMaterial.colorWrite,true);assert.ok(rig.root.matrix.equals(before));
  const bagPosition=avatar.bag.root.getWorldPosition(new THREE.Vector3());
  assert.ok(player.worldToLocal(bagPosition).distanceTo(avatar.bag.root.position)<1e-8);
  camera.position.set(0,8,6);avatar.update({camera,rig,clubId:'driver',clubVisible:false});
  avatar.bag.root.traverse(part=>{if(part.isMesh)assert.equal(part.material.colorWrite,true);});
  assert.equal(avatar.worldClubs.visible,true);
});

test('the bag sways smoothly while walking and turning, then settles back against the body',()=>{
  const {player,camera,clubRigs,avatar}=setup(),rig=clubRigs.driver,bag=avatar.bag.root;
  const update=()=>avatar.update({camera,rig,dt:1/60});
  update();const rest=bag.position.clone(),rotation=bag.rotation.clone();
  let sway=0,travel=0;
  for(let i=0;i<90;i++){
    player.position.z-=.05;player.rotation.y+=.012;update();
    sway=Math.max(sway,Math.abs(bag.rotation.z-rotation.z));
    travel=Math.max(travel,bag.position.distanceTo(rest));
    assert.ok(bag.position.distanceTo(rest)<.075,'the shoulder pivot keeps the swinging bag close to the body');
  }
  assert.ok(sway>.025);assert.ok(travel>.025,'the bag visibly bounces and swings with the footsteps');
  assert.ok(Math.abs(bag.rotation.y)>.005,'turning adds a small lag');
  const before=bag.quaternion.clone();update();
  assert.ok(before.angleTo(bag.quaternion)<.03,'stopping does not snap the bag');
  for(let i=0;i<180;i++)update();
  assert.ok(bag.position.distanceTo(rest)<.0001);
  assert.ok(bag.quaternion.angleTo(new THREE.Quaternion().setFromEuler(rotation))<.0001);
});

test('the carrying point stays near the shoulder while the lower bag swings and reacts to jumping',()=>{
  const bag=createPlayerGolfBag(),pivot=new THREE.Vector3(0,PLAYER_BAG_HEIGHT-.04,.02);
  bag.root.updateMatrixWorld(true);const rest=bag.root.localToWorld(pivot.clone()),position=bag.root.position.clone();
  let swing=0;
  for(let frame=0;frame<100;frame++){
    bag.update(1/60,{gait:{x:0,z:-3,phase:frame*.15,bob:.007*(1-Math.cos(frame*.3)),air:0},turnRate:Math.sin(frame*.1)});
    bag.root.updateMatrixWorld(true);
    assert.ok(bag.root.localToWorld(pivot.clone()).distanceTo(rest)<.05,'the strap attachment does not drift away from the shoulder');
    swing=Math.max(swing,bag.root.position.distanceTo(position));
  }
  assert.ok(swing>.025);
  const still=createPlayerGolfBag(),jumping=createPlayerGolfBag();
  for(let frame=0;frame<12;frame++){still.update(1/60);jumping.update(1/60,{verticalSpeed:4});}
  assert.ok(jumping.root.position.y<still.root.position.y-.008,'the bag trails behind the rising body instead of being rigidly glued to it');
});

test('carried club heads stay clear of the golfer head through walking and turn sway',()=>{
  const {player,camera,clubRigs,avatar}=setup(),head=avatar.character.parts.head;
  const centre=new THREE.Vector3(),point=new THREE.Vector3(),radius=head.geometry.parameters.radius*avatar.body.scale.y;
  for(let frame=0;frame<60;frame++){
    player.position.z-=.08;player.rotation.y+=Math.sin(frame*.2)*.04;
    avatar.update({camera,rig:clubRigs.driver,dt:1/60});player.updateMatrixWorld(true);
    head.getWorldPosition(centre);
    for(const [id,copy] of avatar.bag.clubs){
      copy.children[0].traverse(part=>{
        if(!part.isMesh)return;
        const vertices=part.geometry.attributes.position;
        for(let i=0;i<vertices.count;i++){
          point.fromBufferAttribute(vertices,i).applyMatrix4(part.matrixWorld);
          assert.ok(point.distanceTo(centre)>radius+.03,`${id} stays outside the head`);
        }
      });
    }
  }
});

test('every packed shaft enters through the opening and stays inside the bag through sway',()=>{
  const {player,camera,clubRigs,avatar}=setup(),point=new THREE.Vector3(),inverse=new THREE.Matrix4();
  for(let frame=0;frame<40;frame++){
    player.position.z-=.06;player.rotation.y+=.025;
    avatar.update({camera,rig:clubRigs.driver,dt:1/60});player.updateMatrixWorld(true);
    inverse.copy(avatar.bag.root.matrixWorld).invert();
    for(const [id,copy] of avatar.bag.clubs){
      let inside=0,headLow=Infinity;
      copy.traverse(part=>{
        if(!part.isMesh)return;
        const vertices=part.geometry.attributes.position;
        for(let i=0;i<vertices.count;i++){
          point.fromBufferAttribute(vertices,i).applyMatrix4(part.matrixWorld).applyMatrix4(inverse);
          if(part===copy.children[1]||part.parent===copy.children[1]){
            if(point.y<=PLAYER_BAG_HEIGHT){
              inside++;assert.ok(Math.hypot(point.x,point.z)<.125,`${id} shaft stays inside the bag wall`);
              assert.ok(point.y>.06,`${id} shaft does not pierce the base`);
            }
          }else headLow=Math.min(headLow,point.y);
        }
      });
      assert.ok(inside>0,`${id} goes into the opening`);
      assert.ok(headLow>PLAYER_BAG_HEIGHT+.03,`${id} head stays above the rim`);
    }
  }
});

test('packed clubs never overlap each other while moving independently and easing to rest',()=>{
  const {player,camera,clubRigs,avatar}=setup(),shapes=[],rest=new Map();
  for(const [id,copy] of avatar.bag.clubs){
    rest.set(id,{position:copy.position.clone(),rotation:copy.quaternion.clone()});
    const parts=[];
    copy.traverse(mesh=>{
      if(!mesh.isMesh||mesh.geometry.type==='ShapeGeometry')return;
      mesh.geometry.computeBoundingBox();parts.push({mesh,local:new OBB().fromBox3(mesh.geometry.boundingBox),world:new OBB()});
    });
    shapes.push({id,parts});
  }
  const update=()=>{avatar.update({camera,rig:clubRigs.driver,dt:1/60});player.updateMatrixWorld(true);};
  let motion=0,rocking=0;
  for(let frame=0;frame<100;frame++){
    player.position.z-=.09;player.rotation.y+=Math.sin(frame*.2)*.06;update();
    for(const [id,copy] of avatar.bag.clubs){
      motion=Math.max(motion,copy.position.distanceTo(rest.get(id).position));
      rocking=Math.max(rocking,copy.quaternion.angleTo(rest.get(id).rotation));
    }
    for(const {parts} of shapes)for(const p of parts){
      p.world.copy(p.local).applyMatrix4(p.mesh.matrixWorld);
      p.world.center.copy(p.local.center).applyMatrix4(p.mesh.matrixWorld);p.world.halfSize.addScalar(.001);
    }
    for(let i=0;i<shapes.length;i++)for(let j=0;j<i;j++){
      assert.ok(!shapes[i].parts.some(a=>shapes[j].parts.some(b=>a.world.intersectsOBB(b.world))),`${shapes[i].id} and ${shapes[j].id} stay separate`);
    }
  }
  assert.ok(motion>.015,'individual clubs visibly shift within their own slots while running');
  assert.ok(rocking>.04,'restrained independent tilts stay visible without rocking the entire bundle');
  for(let i=0;i<180;i++)update();
  for(const [id,copy] of avatar.bag.clubs){
    assert.ok(copy.position.distanceTo(rest.get(id).position)<.0001);
    assert.ok(copy.quaternion.angleTo(rest.get(id).rotation)<.0001);
  }
});

test('the strap stays attached to the swaying bag and hugs the shoulder instead of floating with it',()=>{
  const {player,camera,clubRigs,avatar}=setup(),strap=avatar.bag.root.getObjectByName('Carrying strap');
  const vertices=strap.geometry.attributes.position,centre=new THREE.Vector3(),point=new THREE.Vector3();
  const sides=strap.userData.ropeSides;
  const ring=index=>{
    index*=strap.userData.ropeSegments/40;
    centre.set(0,0,0);
    for(let j=0;j<sides;j++)centre.add(point.fromBufferAttribute(vertices,index*sides+j));
    return centre.divideScalar(sides);
  };
  for(let frame=0;frame<80;frame++){
    player.position.z-=.07;player.rotation.y+=.02;
    avatar.update({camera,rig:clubRigs.driver,dt:1/60});player.updateMatrixWorld(true);
    assert.ok(ring(0).distanceTo(new THREE.Vector3(-.035,PLAYER_BAG_HEIGHT-.08,-.15))<1e-6);
    assert.ok(ring(40).distanceTo(new THREE.Vector3(.145,PLAYER_BAG_HEIGHT-.38,-.085))<1e-6);
    const shoulder=player.worldToLocal(strap.localToWorld(ring(8).clone()));
    assert.ok(shoulder.distanceTo(new THREE.Vector3(-.09,.98+avatar.character.gait.bob-PLAYER_LEG_HEIGHT_LOSS,.10))<.025,'the rope stays close to the shoulder');
    const toBody=value=>player.worldToLocal(strap.localToWorld(value.clone()));
    const front=toBody(ring(14)),hip=toBody(ring(24));front.z=hip.z=0;
    const line=new THREE.Line3(front,hip),skin=avatar.body.getObjectByName('Stick body');
    let previousWidth;
    for(let i=0;i<=40;i++){
      const ringIndex=i*strap.userData.ropeSegments/40;
      const middle=ring(i).clone(),width=new THREE.Vector3().fromBufferAttribute(vertices,ringIndex*sides).sub(middle).normalize();
      if(previousWidth)assert.ok(width.dot(previousWidth)>.85,'the rope frame never flips sharply');
      previousWidth=width;
      for(let j=0;j<sides;j++){
        const surface=new THREE.Vector3().fromBufferAttribute(vertices,ringIndex*sides+j),r=surface.distanceTo(middle);
        assert.ok(r>strap.userData.ropeRadius*.75&&r<strap.userData.ropeRadius*1.001,'twisted strands stay inside a round rope envelope');
      }
      if(i>=12&&i<=28){
        const inBody=toBody(middle),projected=inBody.clone();projected.z=0;
        if(i>=16&&i<=22)assert.ok(line.closestPointToPoint(projected,true,new THREE.Vector3()).distanceTo(projected)<.006,'the middle chest run stays taut while the ends round the shoulder and hip');
        if(frame%39===0&&i>=14&&i<=26){
          const origin=player.localToWorld(new THREE.Vector3(inBody.x,inBody.y,-1));
          const direction=new THREE.Vector3(0,0,1).transformDirection(player.matrixWorld);
          const hit=new THREE.Raycaster(origin,direction).intersectObjects([skin,avatar.character.clothing.shirt,avatar.character.clothing.shorts])[0];
          assert.ok(hit,`the chest is behind front strap sample ${i}`);
          const gap=player.worldToLocal(hit.point).z-inBody.z;
          assert.ok(gap>strap.userData.ropeRadius+.002&&gap<strap.userData.ropeRadius+.016,`the rope stays tight to the clothes without clipping: ${gap}`);
        }
      }
    }
  }
});

test('the open bag has a deep, dark lining with its floor at the bottom',()=>{
  const {root}=createPlayerGolfBag(),lining=root.getObjectByName('Bag lining');root.updateMatrixWorld(true);
  const direction=new THREE.Vector3(0,-1,0).transformDirection(lining.matrixWorld);
  const shells=root.children.filter(mesh=>mesh.isMesh&&mesh.name!=='Carrying strap');
  for(const x of [0,.065,-.065]){
    const origin=lining.localToWorld(new THREE.Vector3(x,PLAYER_BAG_HEIGHT+.01,0));
    const hit=new THREE.Raycaster(origin,direction).intersectObjects(shells)[0];
    assert.ok(hit,'the lining closes the bottom');
    assert.equal(hit.object,lining,'no lid covers the mouth');
    assert.ok(lining.worldToLocal(hit.point).y<.04,'the opening reaches the bottom of the bag');
  }
  assert.equal(lining.material.isMeshBasicMaterial,true,'the interior stays dark under portrait lighting');
  const position=lining.geometry.attributes.position,color=lining.geometry.attributes.color;
  let floor=0,rim=1;
  for(let i=0;i<position.count;i++){
    if(position.getY(i)<.03)floor=Math.max(floor,color.getX(i));
    if(position.getY(i)>.53)rim=Math.min(rim,color.getX(i));
  }
  assert.ok(floor<.1&&rim>.8,'the lining becomes much darker with depth');
});

test('loose clubs move independently, carry momentum after stopping and settle back into their slots',()=>{
  const bag=createPlayerGolfBag(),a=bag.clubs.get('driver'),b=bag.clubs.get('iron7');
  const relative=()=>a.quaternion.clone().invert().multiply(b.quaternion),rest=relative();let variation=0;
  for(let i=0;i<90;i++){
    bag.update(1/60,{gait:{x:0,z:4,phase:i*.22,bob:.005*(1-Math.cos(i*.44)),air:0},turnRate:Math.sin(i*.15)});
    variation=Math.max(variation,relative().angleTo(rest));
  }
  assert.ok(variation>.02,'the clubs have distinct movement within the shared bag sway');
  const stopping=relative();for(let i=0;i<8;i++)bag.update(1/60);
  assert.ok(relative().angleTo(stopping)>.002,'club momentum continues after the golfer stops');
  for(let i=0;i<180;i++)bag.update(1/60);
  assert.ok(relative().angleTo(rest)<.0001,'the clubs settle without getting stuck');
});

test('the whole rope clears the posed torso, shirt and shorts while walking',()=>{
  const {player,camera,clubRigs,avatar}=setup(),skin=avatar.character.parts.body;
  const strap=avatar.bag.root.getObjectByName('Carrying strap'),vertices=strap.geometry.attributes.position;
  const point=new THREE.Vector3(),direction=new THREE.Vector3(),origin=new THREE.Vector3(),ray=new THREE.Raycaster();let checked=0;
  for(let frame=0;frame<=40;frame++){
    player.position.z-=.07;player.rotation.y+=.02;avatar.update({camera,rig:clubRigs.driver,dt:1/60});player.updateMatrixWorld(true);
    if(frame!==0&&frame!==40)continue;
    for(let i=0;i<vertices.count;i+=8){
      point.fromBufferAttribute(vertices,i);strap.localToWorld(point);player.worldToLocal(point);
      direction.set(point.x,0,point.z-avatar.body.position.z);const radius=direction.length();if(radius<1e-6)continue;
      direction.divideScalar(radius);origin.set(0,point.y,avatar.body.position.z).addScaledVector(direction,.65);
      player.localToWorld(origin);direction.negate().transformDirection(player.matrixWorld);ray.set(origin,direction);
      const hit=ray.intersectObjects([skin,avatar.character.clothing.shirt,avatar.character.clothing.shorts])[0];if(!hit)continue;
      player.worldToLocal(hit.point);const surface=Math.hypot(hit.point.x,hit.point.z-avatar.body.position.z);
      assert.ok(radius-surface>.001,`strap vertex ${i}, frame ${frame} remains outside the body: ${radius-surface}`);checked++;
    }
  }
  assert.ok(checked>400,'front, side and back strap surfaces were checked against the actual skin');
});

test('both rope ends are secured inside attachment loops fixed to the bag',()=>{
  const {avatar}=setup(),strap=avatar.bag.root.getObjectByName('Carrying strap'),p=strap.geometry.attributes.position;
  for(const [index,name] of ['Upper rope attachment','Lower rope attachment'].entries()){
    const attachment=strap.getObjectByName(name),centre=new THREE.Vector3(),ring=index?strap.userData.ropeSegments:0;
    const sides=strap.userData.ropeSides;
    for(let j=0;j<sides;j++)centre.add(new THREE.Vector3().fromBufferAttribute(p,ring*sides+j));centre.divideScalar(sides);
    assert.ok(centre.distanceTo(attachment.position)<1e-7);
    assert.ok(attachment.getObjectByName('Bag rope attachment loop'));
    assert.ok(attachment.getObjectByName('Leather rope mounting patch'));
    assert.ok(attachment.getObjectByName('Rope end knot'));
  }
});

test('the rope bends gradually around the shoulder and hip without hard elbows while moving',()=>{
  const {player,camera,clubRigs,avatar}=setup(),strap=avatar.bag.root.getObjectByName('Carrying strap');
  const p=strap.geometry.attributes.position,segments=strap.userData.ropeSegments,sides=strap.userData.ropeSides;
  const centres=Array.from({length:segments+1},()=>new THREE.Vector3()),before=new THREE.Vector3(),after=new THREE.Vector3();
  for(let frame=0;frame<60;frame++){
    player.position.z-=.065;player.rotation.y+=Math.sin(frame*.2)*.025;
    avatar.update({camera,rig:clubRigs.driver,dt:1/60});
    for(let ring=0;ring<=segments;ring++){
      centres[ring].set(0,0,0);
      for(let j=0;j<sides;j++)centres[ring].add(new THREE.Vector3().fromBufferAttribute(p,ring*sides+j));
      centres[ring].divideScalar(sides);
    }
    for(let ring=1;ring<segments;ring++){
      before.subVectors(centres[ring],centres[ring-1]);after.subVectors(centres[ring+1],centres[ring]);
      assert.ok(before.angleTo(after)<.4,`ring ${ring} turns smoothly instead of forming a kink`);
    }
  }
});

test('the rope has three twisting strand ridges around a straight diagonal chest run',()=>{
  const {avatar}=setup(),strap=avatar.bag.root.getObjectByName('Carrying strap'),p=strap.geometry.attributes.position;
  const sides=strap.userData.ropeSides,segments=strap.userData.ropeSegments;
  const profiles=[];
  for(const ring of [0,Math.round(segments*.4),Math.round(segments*.45)]){
    const points=Array.from({length:sides},(_,j)=>new THREE.Vector3().fromBufferAttribute(p,ring*sides+j));
    const centre=points.reduce((sum,v)=>sum.add(v),new THREE.Vector3()).divideScalar(sides),radii=points.map(v=>v.distanceTo(centre));
    assert.ok(Math.max(...radii)-Math.min(...radii)>.002,'twist grooves have real depth');
    for(let j=0;j<sides;j++)assert.ok(Math.abs(radii[j]-radii[(j+sides/3)%sides])<1e-7,'three strands repeat around each cross-section');
    profiles.push(radii);
  }
  assert.ok(profiles[1].some((r,j)=>Math.abs(r-profiles[2][j])>.0005),'the ridges spiral along the rope instead of forming straight ribs');
});
