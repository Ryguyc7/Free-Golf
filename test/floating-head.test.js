import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createSiegeStickGolfer } from '../src/characters/siege-stick-golfer.js';
import { createStickStyling } from '../src/characters/stick-style.js';
import { golferModelHeight } from '../src/player-proportions.js';

test('the visible neck is removed below the collar without moving or resizing the head',()=>{
  const character=createSiegeStickGolfer(),head=character.parts.head,body=character.parts.body;
  createStickStyling(character).apply({skin:'tan',shirt:'forest',pants:'cream'});
  const initialY=head.position.y,radius=head.geometry.parameters.radius,point=new THREE.Vector3();
  const positions=body.geometry.attributes.position;
  for(let i=0;i<positions.count;i++)assert.ok(positions.getY(i)<=golferModelHeight(1.075)+1e-6,'no neck skin remains above the hidden collar cap');
  for(const movement of [{grounded:true},{grounded:true,z:-3},{seated:true}]){
    character.updateLocomotion(1/60,movement);character.root.updateMatrixWorld(true);
    let top=-Infinity;
    for(let i=0;i<positions.count;i++)top=Math.max(top,body.getVertexPosition(i,point).y);
    assert.ok(head.position.y-radius-top>.01,'the head remains separated from the body skin in each pose');
  }
  character.updateLocomotion(1/60,{grounded:true});
  assert.ok(Math.abs(head.position.y-initialY)<.001);assert.equal(head.geometry.parameters.radius,radius);
});
