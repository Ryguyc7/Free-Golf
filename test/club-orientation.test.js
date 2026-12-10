import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { orientClubHead } from '../src/club-models.js';
import { CLUBS,CLUB_ORDER } from '../src/physics.js';

test('moving the clubhead across its reach does not bank or twist the face',()=>{
  const head=new THREE.Group();
  for(const id of CLUB_ORDER){
    orientClubHead(head,CLUBS[id]);
    const reference=head.quaternion.clone();
    for(const [x,y,z] of [[-1,.1,-1.9],[0,.5,-1],[1.4,.9,-.6]]){
      head.position.set(x,y,z);orientClubHead(head,CLUBS[id]);
      assert.ok(head.quaternion.angleTo(reference)<1e-7,id);
      const face=new THREE.Vector3(-1,0,0).applyQuaternion(head.quaternion);
      assert.ok(Math.abs(face.z)<1e-10,id);
      assert.ok(face.y>0,id);
    }
  }
});

test('intentional face adjustment still opens and closes the striking face',()=>{
  const head=new THREE.Group();
  orientClubHead(head,CLUBS.driver,.2);
  const open=new THREE.Vector3(-1,0,0).applyQuaternion(head.quaternion);
  orientClubHead(head,CLUBS.driver,-.2);
  const closed=new THREE.Vector3(-1,0,0).applyQuaternion(head.quaternion);
  assert.ok(open.z<0&&closed.z>0);
  assert.ok(Math.abs(open.y-closed.y)<1e-10);
});
