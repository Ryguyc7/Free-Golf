import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {OBB} from 'three/addons/math/OBB.js';
import {createPlayerGolfBag,PLAYER_BAG_HEIGHT} from '../src/player-golf-bag.js';

test('independently swaying clubs stay above the rim, inside the bag and separate from their neighbours',()=>{
  const bag=createPlayerGolfBag(),inverse=new THREE.Matrix4(),point=new THREE.Vector3();
  const shapes=[...bag.clubs].map(([id,copy])=>{
    const parts=[];copy.traverse(mesh=>{
      if(!mesh.isMesh||mesh.geometry.type==='ShapeGeometry')return;
      mesh.geometry.computeBoundingBox();parts.push({mesh,local:new OBB().fromBox3(mesh.geometry.boundingBox),world:new OBB()});
    });return {id,copy,parts};
  });
  for(let frame=0;frame<180;frame++){
    bag.update(1/60,{gait:{x:Math.sin(frame*.09)*3,z:4,phase:frame*.23,bob:.006*(1-Math.cos(frame*.46)),air:0},turnRate:Math.sin(frame*.13)*2});
    bag.root.updateMatrixWorld(true);inverse.copy(bag.root.matrixWorld).invert();
    for(const {id,copy,parts} of shapes){
      let inside=0;
      const shaft=copy.children[1],p=shaft.geometry.attributes.position;
      for(let i=0;i<p.count;i++){
        point.fromBufferAttribute(p,i).applyMatrix4(shaft.matrixWorld).applyMatrix4(inverse);
        if(point.y<=PLAYER_BAG_HEIGHT){inside++;assert.ok(Math.hypot(point.x,point.z)<.125,`${id} shaft clears the bag wall`);assert.ok(point.y>.06);}
      }
      assert.ok(inside>0,`${id} still enters its opening`);
      copy.children[0].traverse(mesh=>{
        if(!mesh.isMesh)return;
        const p=mesh.geometry.attributes.position;
        for(let i=0;i<p.count;i++){
          point.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld).applyMatrix4(inverse);
          assert.ok(point.y>PLAYER_BAG_HEIGHT+.03,`${id} head does not sink into the rim`);
        }
      });
      for(const part of parts){part.world.copy(part.local).applyMatrix4(part.mesh.matrixWorld);part.world.center.copy(part.local.center).applyMatrix4(part.mesh.matrixWorld);part.world.halfSize.addScalar(.001);}
    }
    for(let i=0;i<shapes.length;i++)for(let j=0;j<i;j++){
      assert.ok(!shapes[i].parts.some(a=>shapes[j].parts.some(b=>a.world.intersectsOBB(b.world))),`${shapes[i].id} and ${shapes[j].id} do not cut through each other`);
    }
  }
});

test('every pair of packed clubs has independent motion and settles smoothly after stopping',()=>{
  const bag=createPlayerGolfBag(),clubs=[...bag.clubs.values()],pairs=[];
  for(let i=0;i<clubs.length;i++)for(let j=0;j<i;j++)pairs.push({a:clubs[i],b:clubs[j],rest:clubs[i].quaternion.clone().invert().multiply(clubs[j].quaternion),variation:0});
  for(let frame=0;frame<120;frame++){
    bag.update(1/60,{gait:{x:0,z:4,phase:frame*.22,air:0},turnRate:Math.sin(frame*.11)});
    for(const pair of pairs)pair.variation=Math.max(pair.variation,pair.a.quaternion.clone().invert().multiply(pair.b.quaternion).angleTo(pair.rest));
  }
  for(const pair of pairs)assert.ok(pair.variation>.04,'each pair visibly changes its relative angle');
  const before=clubs.map(club=>club.quaternion.clone());bag.update(1/60);
  for(let i=0;i<clubs.length;i++)assert.ok(clubs[i].quaternion.angleTo(before[i])<.035,'no snap when the player stops');
  for(let frame=0;frame<240;frame++)bag.update(1/60);
  for(const pair of pairs)assert.ok(pair.a.quaternion.clone().invert().multiply(pair.b.quaternion).angleTo(pair.rest)<.0001);
});
