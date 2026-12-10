import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createClubRig } from '../src/club-rig.js';
import { createImpactModels } from '../src/impact-models.js';
import { clubFaceSize } from '../src/club-impact.js';
import { BALL_RADIUS, CLUBS } from '../src/physics.js';

const material=new THREE.MeshStandardMaterial();
const rig=createClubRig(CLUBS.putter,{metal:material,dark:material,shaft:material,rubber:material});
const ballMesh=new THREE.Mesh(new THREE.SphereGeometry(BALL_RADIUS,24,16),material);
const cameraPosition=new THREE.Vector3(-1,.245,.19);

test('actual front, back and glancing ball contact marks face the preview camera',()=>{
  for(const normal of [new THREE.Vector3(1,0,0),new THREE.Vector3(-1,0,0),new THREE.Vector3(.6,-.8,0),new THREE.Vector3(0,-1,0),new THREE.Vector3(0,0,1)]){
    const impact={name:CLUBS.putter.name,kind:'putter',size:clubFaceSize(CLUBS.putter),face:{x:.01,y:0},ball:{x:-normal.z,y:-normal.y},ballNormal:normal,backhand:normal.x<0};
    const models=createImpactModels(rig,ballMesh,impact,cameraPosition);
    models.root.updateMatrixWorld(true);
    const mark=models.ballMark.getWorldPosition(new THREE.Vector3());
    const centre=models.ball.getWorldPosition(new THREE.Vector3());
    const outward=new THREE.Vector3(0,0,1).applyQuaternion(models.ballMark.getWorldQuaternion(new THREE.Quaternion()));
    assert.ok(outward.dot(cameraPosition.clone().sub(mark).normalize())>.3);
    assert.ok(mark.clone().sub(centre).normalize().dot(cameraPosition.clone().sub(centre).normalize())>.35);
    assert.ok(Math.abs(models.ballMark.position.length()-(BALL_RADIUS+.001))<1e-10);
    assert.ok(models.ballMark.position.clone().normalize().distanceTo(normal)<1e-10);
    assert.equal(models.ball.geometry,ballMesh.geometry);
    assert.equal(models.ball.material,ballMesh.material);
    models.dispose();
  }
});
