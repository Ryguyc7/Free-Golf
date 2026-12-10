import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { GolferCustomizationView } from '../src/golfer-customization-view.js';
import { createPlayerAvatar } from '../src/player-avatar.js';
import { applyPlayerLook, CAMERA_PITCH_LIMIT } from '../src/camera-look.js';
import {gearRackPreviewPose} from '../src/groundskeeper-shack.js';

function setup(aspect=16/9){
  const scene=new THREE.Scene(),player=new THREE.Group(),camera=new THREE.PerspectiveCamera(72,aspect,.05,1000);
  scene.add(player);player.position.set(12,4,-8);player.rotation.y=.7;player.add(camera);
  camera.position.set(0,1.286,0);camera.rotation.x=-.3;scene.updateMatrixWorld(true);
  return {scene,player,camera,view:new GolferCustomizationView({scene,player,camera})};
}
function settle(view){for(let i=0;i<90;i++)view.update(1/60);}

test('customization frames the whole golfer on the right at different screen sizes',()=>{
  for(const aspect of [16/9,1,.75]){
    const {player,camera,view}=setup(aspect);const position=player.position.clone();
    view.open();view.update(0);assert.equal(camera.fov,72);settle(view);
    for(const y of [.05,.78,1.5]){
      const point=player.localToWorld(new THREE.Vector3(0,y,.1)).project(camera);
      assert.ok(point.x>.2&&point.x<.8,`right-side framing ${point.x}`);
      assert.ok(Math.abs(point.y)<.95,`full-body framing ${point.y}`);
    }
    assert.ok(player.position.equals(position));assert.equal(camera.fov,38);
    assert.equal(view.lighting.amount,1);view.destroy();
  }
});

test('rotation eases toward drag input and returns to the front',()=>{
  const {player,view}=setup();view.open();settle(view);const yaw=player.rotation.y;
  view.rotate(Math.PI/2);view.update(1/60);
  assert.ok(player.rotation.y>yaw&&player.rotation.y<yaw+Math.PI/2);
  settle(view);assert.ok(Math.abs(player.rotation.y-yaw-Math.PI/2)<.001);
  view.resetRotation();settle(view);assert.ok(Math.abs(player.rotation.y-yaw)<.001);
});

test('a porch preview faces out through the open front at every incoming heading',()=>{
  for(const yaw of [-Math.PI,-1.4,0,1.8,Math.PI]){
    const {player,camera,view}=setup();player.rotation.y=yaw;
    const origin=player.position.clone(),originalYaw=player.rotation.clone(),originalCamera=camera.rotation.clone();
    const porch=new THREE.Group();porch.rotation.y=-1.47;porch.position.copy(origin);
    const outward=new THREE.Vector3(0,0,1).applyQuaternion(porch.quaternion);
    const facing=porch.quaternion.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),Math.PI));
    view.open({facing});settle(view);
    assert.ok(camera.position.clone().sub(origin).dot(outward)>3,'camera stays outside the open front, away from the back wall');
    const front=new THREE.Vector3(0,0,-1).applyQuaternion(player.quaternion);
    assert.ok(front.distanceTo(outward)<1e-7,'golfer initially faces the preview camera');
    for(const y of [.05,.78,1.5]){
      const point=origin.clone().add(new THREE.Vector3(0,y,0)).project(camera);
      assert.ok(point.x>.2&&point.x<.8&&Math.abs(point.y)<.95,'whole golfer stays in the right preview area');
    }
    view.rotate(1.5);settle(view);
    assert.ok(player.position.equals(origin));
    view.close();settle(view);
    assert.equal(player.rotation.y,originalYaw.y);assert.equal(camera.rotation.x,originalCamera.x);
    assert.ok(player.position.equals(origin),'closing does not move the player from the rack');
    view.destroy();
  }
});

test('gear-up uses the same clear display spot and framing from every approach, then restores the original spot',()=>{
  const porch=new THREE.Group();porch.position.set(9,2,-5);porch.rotation.y=-1.47;porch.updateMatrixWorld(true);
  const pose=gearRackPreviewPose(porch);let expectedCamera;
  for(const aspect of [16/9,1,.75])for(const [x,z,yaw] of [[-2.3,.6,-2],[-1.1,1.8,0],[.3,2.5,2.4]]){
    const {player,camera,view}=setup(aspect);
    player.position.copy(porch.localToWorld(new THREE.Vector3(x,.035,z)));player.rotation.y=yaw;
    const original=player.position.clone(),look=camera.rotation.clone();
    view.open(pose);view.update(.1);
    assert.ok(player.position.distanceTo(original)>0&&player.position.distanceTo(pose.position)>0,'move smoothly to the display spot');
    settle(view);assert.ok(player.position.distanceTo(pose.position)<1e-7);
    if(!expectedCamera)expectedCamera=camera.position.clone();
    assert.ok(camera.position.distanceTo(expectedCamera)<1e-7,'camera position is independent of arrival spot and heading');
    for(const height of [.05,.78,1.5]){const p=pose.position.clone().add(new THREE.Vector3(0,height,0)).project(camera);assert.ok(p.x>.2&&p.x<.8&&Math.abs(p.y)<.95);}
    view.rotate(Math.PI);settle(view);assert.ok(player.position.distanceTo(pose.position)<1e-7,'drag only changes rotation');
    view.close();view.update(.1);assert.ok(player.position.distanceTo(original)>0,'return smoothly');settle(view);
    assert.ok(player.position.equals(original));assert.equal(player.rotation.y,yaw);assert.equal(camera.rotation.x,look.x);
    assert.equal(camera.parent,player);view.destroy();
  }
});

test('closing or disposing gear-up during the entrance also restores the exact original player and camera pose',()=>{
  for(const destroy of [false,true]){
    const {player,camera,view}=setup(),position=player.position.clone(),rotation=camera.rotation.clone();
    view.open({position:new THREE.Vector3(2,1,3),facing:new THREE.Quaternion()});view.update(.17);
    if(destroy)view.destroy();else{view.close();settle(view);}
    assert.ok(player.position.equals(position));assert.equal(camera.parent,player);assert.ok(camera.rotation.equals(rotation));assert.equal(view.active,false);
  }
});

test('turning the preview smoothly rotates the golfer while the legs stay still',()=>{
  const {player,camera,view}=setup(),avatar=createPlayerAvatar(player,{storage:null}),origin=player.position.clone();
  view.open();settle(view);const facing=player.rotation.y;view.rotate(Math.PI*2);
  for(let frame=0;frame<150;frame++){
    view.update(1/60);
    avatar.update({camera,showWorldClub:false,clubVisible:false,dt:1/60,moving:false});
    const legs=avatar.character.gait.legs;
    assert.ok(legs.every(leg=>leg.lift<.0001),'rotating does not trigger walking or foot lifts');
    assert.ok(player.position.equals(origin),'rotation stays in place');
  }
  assert.ok(Math.abs(player.rotation.y-facing-Math.PI*2)<.001,'drag rotation still completes');
  for(let frame=0;frame<120;frame++){
    view.update(1/60);avatar.update({camera,showWorldClub:false,clubVisible:false,dt:1/60,moving:false});
  }
  assert.ok(avatar.character.gait.legs.every(leg=>leg.lift<.0001));
  view.close();settle(view);
});

test('closing restores the camera parent, local pose, field of view and player orientation',()=>{
  const {player,camera,view}=setup();const pose=camera.position.clone(),rotation=camera.quaternion.clone(),facing=player.quaternion.clone();
  view.open();assert.equal(view.open(),false);settle(view);view.rotate(2);settle(view);
  assert.equal(view.close(),true);assert.equal(view.close(),false);view.update(.1);assert.equal(view.active,true);
  settle(view);assert.equal(view.active,false);assert.equal(view.lighting.amount,0);
  assert.equal(camera.parent,player);assert.ok(camera.position.equals(pose));assert.ok(camera.quaternion.angleTo(rotation)<1e-7);
  assert.ok(player.quaternion.angleTo(facing)<1e-7);assert.equal(camera.fov,72);
  view.open();view.destroy();assert.equal(view.active,false);assert.equal(view.lighting.amount,0);
});

test('exiting customization preserves mouse look directions at every compass heading',()=>{
  for(const yaw of [-7,-Math.PI,-2.4,-1.7,0,1.7,2.4,Math.PI,7])for(const pitch of [-CAMERA_PITCH_LIMIT,-.4,.6,CAMERA_PITCH_LIMIT]){
    const {player,camera,view}=setup();player.rotation.set(0,yaw,0);camera.rotation.set(pitch,0,0);
    for(let cycle=0;cycle<3;cycle++){
      const beforePlayer=player.rotation.clone(),beforeCamera=camera.rotation.clone();
      const reference=new THREE.Group(),referenceCamera=new THREE.PerspectiveCamera();reference.add(referenceCamera);
      reference.rotation.copy(beforePlayer);referenceCamera.rotation.copy(beforeCamera);
      view.open();settle(view);view.rotate(cycle%2?-3:4);settle(view);view.close();settle(view);
      for(const [dx,dy] of [[20,-12],[-40,24],[20,-12]]){
        applyPlayerLook(reference,referenceCamera,dx,dy);applyPlayerLook(player,camera,dx,dy);
        reference.updateMatrixWorld(true);player.updateMatrixWorld(true);
        const expected=referenceCamera.getWorldDirection(new THREE.Vector3()),actual=camera.getWorldDirection(new THREE.Vector3());
        assert.ok(actual.distanceTo(expected)<1e-7,`mouse direction is unchanged after preview: yaw ${yaw}, pitch ${pitch}`);
      }
      assert.ok(Math.abs(player.rotation.x)<1e-7&&Math.abs(player.rotation.z)<1e-7,'first-person yaw has no hidden 180-degree pitch or roll');
    }
    view.destroy();
  }
});

test('repeated transitions keep scene light counts stable and settled previews do not rebuild projection',()=>{
  const {scene,camera,view}=setup();scene.add(new THREE.PointLight());
  let lights=0;scene.traverse(node=>{if(node.isLight)lights++;});
  for(let cycle=0;cycle<4;cycle++){
    view.open();settle(view);let count=0;scene.traverse(node=>{if(node.isLight)count++;});assert.equal(count,lights);
    let projections=0,frames=0;
    const projection=camera.updateProjectionMatrix,framing=view.framePortrait;
    camera.updateProjectionMatrix=function(){projections++;return projection.call(this);};
    view.framePortrait=function(){frames++;return framing.call(this);};
    for(let i=0;i<60;i++)view.update(1/60);
    assert.equal(projections,0);assert.equal(frames,0);
    camera.aspect=1.1;view.update(1/60);assert.equal(frames,cycle===0?1:0);
    camera.updateProjectionMatrix=projection;view.framePortrait=framing;
    view.close();settle(view);assert.equal(view.lighting.amount,0);
  }
});
