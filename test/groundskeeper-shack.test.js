import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createGroundskeeperChair} from '../src/groundskeeper-chair.js';
import {placeGroundskeeperShack,gearRackAvailable} from '../src/groundskeeper-shack.js';
import {createSceneryIndex,rockSurfaceAt,separateSceneryPlayer} from '../src/scenery-collision.js';
import {PlayerMovement} from '../src/player-movement.js';
import {resolvePlayerScenery} from '../src/player-scenery.js';
import {PLAYER_HEIGHT} from '../src/player-proportions.js';

test('the porch has three solid walls, an open front and a walkable level floor',()=>{
  const scene=new THREE.Scene(),chair=createGroundskeeperChair();chair.position.set(7,1,3);chair.rotation.y=-1.1;scene.add(chair);
  const shack=placeGroundskeeperShack(scene,chair,{height:()=>1});
  const point=(x,y,z)=>shack.localToWorld(new THREE.Vector3(x,y,z));
  const obstacles=createSceneryIndex(shack.userData.obstacles),floor=shack.userData.obstacles.find(o=>o.name==='Solid walkable porch deck');
  const inside=point(0,0,0),top=rockSurfaceAt(floor,inside.x,inside.z);
  assert.ok(Math.abs(top.height-shack.position.y-.0345)<1e-6);
  const entering=point(-.7,.04,1.27),before=entering.clone();
  separateSceneryPlayer(entering,obstacles);assert.ok(entering.distanceTo(before)<1e-7,'no invisible wall crosses the entrance');
  for(const local of [[0,.04,-1.23],[-1.95,.04,0],[1.95,.04,0]]){
    const p=point(...local),start=p.clone();separateSceneryPlayer(p,obstacles);assert.ok(p.distanceTo(start)>.1,'wall blocks walking');
  }
  assert.ok(Math.abs(chair.position.y-shack.position.y-.035)<1e-8);
  assert.ok(shack.getObjectByName('Soft blue hanging golf shirt'));assert.ok(shack.getObjectByName('Cream hanging golf shorts'));assert.ok(shack.getObjectByName('Sage golf cap'));
  assert.ok(shack.getObjectByName('Wall-mounted golf club rack'));assert.equal(shack.getObjectByName('Blurry single-pass mirror glass'),undefined);
  for(const name of ['Warm porch lamp','Porch lamp wooden mount','Centered porch ceiling light']){
    const part=shack.getObjectByName(name);assert.ok(part);assert.equal(part.position.x,0);assert.equal(part.position.z,0);
  }
  const table=shack.getObjectByName('Keeper front table top');assert.ok(table);
  const tablePosition=table.getWorldPosition(new THREE.Vector3()),localChair=shack.worldToLocal(chair.position.clone());
  assert.ok(table.position.z>localChair.z+.5,'the empty table sits ahead of his chair');
  const tableObstacle=shack.userData.obstacles.find(o=>o.name===table.name);assert.ok(tableObstacle);
  assert.ok(rockSurfaceAt(tableObstacle,tablePosition.x,tablePosition.z).height>shack.position.y+.7);
  assert.ok(shack.userData.obstacles.every(o=>[o.x,o.y,o.z,o.rx,o.ry,o.rz].every(Number.isFinite)));
  shack.userData.dispose();assert.equal(shack.parent,null);
});

test('walking over the porch lip steps up before the capsule hits its side, then walks back down',()=>{
  for(const rotation of [0,-1.47,2.1])for(const fps of [30,60,144]){
    const scene=new THREE.Scene(),chair=createGroundskeeperChair();chair.position.set(8,0,-4);chair.rotation.y=rotation;scene.add(chair);
    const shack=placeGroundskeeperShack(scene,chair,{height:()=>0}),objects=createSceneryIndex(shack.userData.obstacles);
    const position=shack.localToWorld(new THREE.Vector3(-.7,0,2.25));position.y=0;
    const movement=new PlayerMovement(),inward=new THREE.Vector3(0,0,-1).applyQuaternion(shack.quaternion);
    const walk=direction=>{
      for(let i=0;i<fps*.75;i++){
        const previous=position.clone(),height=movement.height,wasGrounded=movement.grounded;
        movement.step(1/fps,{x:inward.x*direction,z:inward.z*direction,externalGround:true});
        position.x+=movement.dx;position.z+=movement.dz;position.y=previous.y+movement.height-height;
        resolvePlayerScenery(position,previous,movement,objects,()=>0,{wasGrounded});
        assert.equal(movement.grounded,true,'no jump, fall or repeated collision at the low lip');
        assert.ok(Math.abs(position.y-previous.y)<.08,'only the small visible step changes feet height');
      }
    };
    walk(1);const inside=shack.worldToLocal(position.clone());assert.ok(inside.z<.7,`walk reached the deck instead of sticking at its edge: ${inside.z}`);
    assert.ok(Math.abs(inside.y-.0345)<1e-7,'feet rest on the visible boards');
    walk(-1);assert.ok(shack.worldToLocal(position.clone()).z>1.8);assert.ok(Math.abs(position.y)<1e-7);
    shack.userData.dispose();
  }
});

test('gear interaction selects the left rack without stealing the keeper interaction',()=>{
  const scene=new THREE.Scene(),chair=createGroundskeeperChair();scene.add(chair);
  const shack=placeGroundskeeperShack(scene,chair,{height:()=>0}),gear=shack.userData.gearPoint;
  assert.equal(gearRackAvailable(shack,chair,gear),true);
  assert.equal(gearRackAvailable(shack,chair,gear,false),false,'menus and dialogue block the rack');
  assert.equal(gearRackAvailable(shack,chair,chair.position),false,'standing at the keeper selects the keeper');
  assert.equal(gearRackAvailable(shack,chair,new THREE.Vector3(20,0,20)),false);
  assert.equal(placeGroundskeeperShack(scene,null,{}),null,'round islands have no orphan building');
});

test('jumping on the porch deck never ejects the golfer sideways',()=>{
  for(const rotation of [0,-1.47,2.1])for(const fps of [30,60,144]){
    const scene=new THREE.Scene(),chair=createGroundskeeperChair();chair.position.set(8,0,-4);chair.rotation.y=rotation;scene.add(chair);
    const shack=placeGroundskeeperShack(scene,chair,{height:()=>0}),objects=createSceneryIndex(shack.userData.obstacles);
    const position=shack.localToWorld(new THREE.Vector3(-.7,.0345,.25)),start=position.clone(),motion=new PlayerMovement();motion.height=position.y;
    for(let jump=0;jump<3;jump++){
      assert.equal(motion.jump(),true);let rise=0;
      for(let i=0;i<fps*1.2;i++){
        const previous=position.clone(),height=motion.height,wasGrounded=motion.grounded;
        motion.step(1/fps,{externalGround:true});position.y+=motion.height-height;
        resolvePlayerScenery(position,previous,motion,objects,()=>0,{wasGrounded});
        assert.ok(Math.hypot(position.x-start.x,position.z-start.z)<1e-6,'a head/roof overlap cannot push the player across the room');
        rise=Math.max(rise,position.y-start.y);
      }
      assert.ok(rise>.78&&rise<.84,'the real golfer fits under the roof during a normal jump');
      assert.equal(motion.grounded,true);assert.ok(Math.abs(position.y-start.y)<1e-6);
    }
    shack.userData.dispose();
  }
});

test('jumping from the table bumps the actual sloped ceiling and lands back on the table',()=>{
  for(const rotation of [0,-1.47,2.1])for(const fps of [30,60,144]){
    const scene=new THREE.Scene(),chair=createGroundskeeperChair();chair.position.set(8,0,-4);chair.rotation.y=rotation;scene.add(chair);
    const shack=placeGroundskeeperShack(scene,chair,{height:()=>0}),objects=createSceneryIndex(shack.userData.obstacles);
    const position=shack.localToWorld(new THREE.Vector3(.8,0,.99));
    const table=shack.userData.obstacles.find(object=>object.name==='Keeper front table top');position.y=rockSurfaceAt(table,position.x,position.z).height;
    const start=position.clone(),motion=new PlayerMovement();motion.height=position.y;motion.jump();
    const ray=new THREE.Raycaster(start,new THREE.Vector3(0,1,0)),roof=shack.getObjectByName('Rounded moss-green porch roof');
    const ceiling=ray.intersectObject(roof)[0].point.y;let bumped=false;
    for(let i=0;i<fps*1.2;i++){
      const previous=position.clone(),height=motion.height,wasGrounded=motion.grounded,vy=motion.vy;
      motion.step(1/fps,{externalGround:true});position.y+=motion.height-height;
      resolvePlayerScenery(position,previous,motion,objects,()=>0,{wasGrounded});
      assert.ok(Math.hypot(position.x-start.x,position.z-start.z)<1e-6,'a ceiling hit stops upward travel without a sideways teleport');
      assert.ok(position.y+PLAYER_HEIGHT<=ceiling+.003,'the head remains below the visible tilted roof');
      if(vy>0&&motion.vy===0&&!motion.grounded)bumped=true;
    }
    assert.ok(bumped);assert.equal(motion.grounded,true);assert.ok(Math.abs(position.y-start.y)<1e-6);shack.userData.dispose();
  }
});
