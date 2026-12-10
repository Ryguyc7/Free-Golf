import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createSiegeStickGolfer} from '../src/characters/siege-stick-golfer.js';
import {createStickClothing} from '../src/characters/stick-clothing.js';
import {updateRackClothes} from '../src/gear-rack-clothes.js';
import {createWallClubRack} from '../src/wall-club-rack.js';

test('rack clothes use the player fabric geometry and details as static rounded meshes',()=>{
  const character=createSiegeStickGolfer(),clothing=createStickClothing(character);
  const style={outfit:'camp',shirt:'blue',pants:'cream',skin:'tan',pantsStyle:'rolled',shirtPattern:'leaves',shortsPattern:'solid'};
  const colors={blue:'#497d9d',cream:'#d7caa5',tan:'#be8a60'};clothing.apply(style,colors);
  const player=new THREE.Group();player.position.set(34,3,-19);player.rotation.y=1.3;player.add(character.root);
  const shirt=new THREE.Group(),shorts=new THREE.Group();updateRackClothes(shirt,shorts,clothing);
  assert.ok(shirt.getObjectByName('Left folded collar'));assert.ok(shirt.getObjectByName('Right folded collar'));
  for(const [root,source,height] of [[shirt,clothing.shirt,.64],[shorts,clothing.shorts,.39]]){
    const copy=root.getObjectByName(source.name);
    assert.equal(copy.isSkinnedMesh,undefined,'display clothes need no animated skeleton');
    assert.equal(copy.geometry.attributes.position.count,source.geometry.attributes.position.count);
    assert.deepEqual(copy.geometry.attributes.clothPoint.array,source.geometry.attributes.clothPoint.array);
    assert.notEqual(copy.material,source.material,'disposing a display cannot dispose the golfer material');
    assert.equal(copy.material.onBeforeCompile,source.material.onBeforeCompile,'use the exact same fabric print, fly and cuff shader');
    assert.equal(copy.material.color.getHexString(),source.material.color.getHexString());
    root.updateMatrixWorld(true);const bounds=new THREE.Box3().setFromObject(root);
    assert.ok(Math.abs(bounds.max.y-bounds.min.y-height)<.001,'the display keeps the real garment proportions');
    const geometry=copy.geometry;clothing.apply({...style,shirt:'cream'},colors);updateRackClothes(shirt,shorts,clothing);
    assert.equal(copy.geometry,geometry,'color and face selections do not rebuild the static mesh');
  }
  const shirtGeometry=shirt.getObjectByName('Golfer shirt').geometry;
  character.updateLocomotion(.2,{x:1,z:2,grounded:true});
  assert.equal(shirt.getObjectByName('Golfer shirt').geometry,shirtGeometry,'walking never animates the hanging clothes');
});

test('the wall display hangs three separated static clubs with their heads up',()=>{
  const rack=createWallClubRack(),clubs=rack.userData.clubs;
  assert.deepEqual(clubs.map(club=>club.id),['driver','wedge','putter']);
  for(let i=0;i<clubs.length;i++){
    const club=clubs[i];assert.ok(club.min[1]>.65);assert.ok(Math.abs(club.max[1]-1.68)<1e-6);
    if(i)assert.ok(club.min[0]>clubs[i-1].max[0]+.025,'club heads and grips cannot overlap their neighbours');
  }
  let meshes=0;rack.traverse(part=>{assert.ok(!part.isCamera&&!part.isSkinnedMesh);if(part.isMesh)meshes++;});
  assert.ok(meshes<30,'small club grooves and grip rings are combined into static batches');
  assert.equal(rack.getObjectByName('Blurry single-pass mirror glass'),undefined);
});
