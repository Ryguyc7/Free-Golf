import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createSiegeStickGolfer} from '../src/characters/siege-stick-golfer.js';
import {createStickStyling,readStickStyle,saveStickStyle,DEFAULT_STICK_STYLE,STICK_SKIN_COLORS} from '../src/characters/stick-style.js';
import {GOLFER_HAT_STYLES,GOLFER_HAT_COLORS} from '../src/characters/golfer-hats.js';

test('ears stay attached to the animated head and match every skin tone',()=>{
  const character=createSiegeStickGolfer(),styling=createStickStyling(character),{head}=character.parts;
  const root=character.headAccessories.root,left=root.getObjectByName('Left ear'),right=root.getObjectByName('Right ear');
  assert.equal(root.parent,head);assert.equal(left.position.x,-right.position.x);
  for(const skin of Object.keys(STICK_SKIN_COLORS)){
    styling.apply({...DEFAULT_STICK_STYLE,skin});assert.equal(left.material,head.material);assert.equal(right.material.color.getHexString(),head.material.color.getHexString());
    assert.equal(root.getObjectByName('Soft inner ear'),undefined,'ears have no separate colored inset');
  }
  const relative=left.position.clone();
  for(const movement of [{x:1,z:2},{seated:true,seatedHeadDrop:.05},{x:0,z:0}]){
    character.updateLocomotion(.1,movement);character.root.updateMatrixWorld(true);
    const point=left.getWorldPosition(new THREE.Vector3());head.worldToLocal(point);assert.ok(point.distanceTo(relative)<1e-7);
  }
});

test('hat styles and colours persist while obsolete hair selections are removed',()=>{
  const character=createSiegeStickGolfer(),styling=createStickStyling(character),accessories=character.headAccessories;
  let saved;const storage={getItem:()=>saved,setItem:(_,value)=>saved=value};
  for(const hat of GOLFER_HAT_STYLES)for(const hatColor of Object.keys(GOLFER_HAT_COLORS)){
    styling.apply({...DEFAULT_STICK_STYLE,hat,hatColor});saveStickStyle(storage,styling.style);
    assert.equal(readStickStyle(storage).hat,hat);assert.equal(readStickStyle(storage).hatColor,hatColor);
    assert.equal(Object.values(accessories.styles).filter(g=>g.visible).length,hat==='none'?0:1);
    assert.equal(accessories.hats.material.color.getHexString(),GOLFER_HAT_COLORS[hatColor].slice(1));
    accessories.hats.root.traverse(mesh=>{
      if(!mesh.isMesh)return;
      assert.ok(mesh.castShadow&&mesh.receiveShadow);
      const positions=mesh.geometry.attributes.position;
      for(let i=0;i<positions.count;i++)assert.ok(Number.isFinite(positions.getX(i)+positions.getY(i)+positions.getZ(i)));
    });
  }
  saved=JSON.stringify({skin:'brown',eyes:'happy',hat:'cap',hair:'curly',hairColor:'copper'});
  const restored=readStickStyle(storage);assert.equal(restored.skin,'brown');assert.equal(restored.hat,'cap');assert.equal(restored.hatColor,'cream');
  assert.equal('hair' in restored,false);assert.equal('hairColor' in restored,false);
  assert.equal(character.parts.head.getObjectByName('Golfer hair'),undefined);
});

test('hats follow the animated head through walking and seated poses',()=>{
  const character=createSiegeStickGolfer(),styling=createStickStyling(character),head=character.parts.head;
  for(const hat of GOLFER_HAT_STYLES.filter(hat=>hat!=='none')){
    styling.apply({...DEFAULT_STICK_STYLE,hat});const group=character.headAccessories.styles[hat],point=group.getWorldPosition(new THREE.Vector3());head.worldToLocal(point);
    for(const movement of [{grounded:true,z:-3},{grounded:true,seated:true},{grounded:true}]){
      character.updateLocomotion(.1,movement);character.root.updateMatrixWorld(true);
      const moved=group.getWorldPosition(new THREE.Vector3());head.worldToLocal(moved);assert.ok(moved.distanceTo(point)<1e-7);
    }
  }
});
