import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createStickFace } from '../src/characters/stick-face.js';
import { FACE_PALETTE, FACE_LAYOUTS, expressionSvg } from '../src/characters/face-expressions.js';
import { GOLFER_EYE_COLORS } from '../src/characters/eye-colors.js';
import { cleanStickStyle, readStickStyle, saveStickStyle } from '../src/characters/stick-style.js';

const setup=()=>createStickFace(new THREE.Mesh(new THREE.SphereGeometry(.28),new THREE.MeshStandardMaterial()));
test('all half-closed eye whites end below their actual upper eyelid curves',()=>{
  const face=setup(),scale=FACE_LAYOUTS.eyes.scale,centre=FACE_LAYOUTS.eyes.y;
  for(const [id,rx,y,bend,tilt] of [['mellow',18,27,-4,0],['tired',14,24,0,0],['focused',15,22,0,2],['droop',17,27,0,0],['bloodshot',18,30,-2,0]]){
    face.apply({eyes:id,skin:'tan'});const g=face.groups.eyes[id].children[0].geometry,p=g.attributes.position;
    const roles=Object.keys(FACE_PALETTE);
    for(let i=0;i<p.count;i++)if(['white','bloodWhite'].includes(roles[g.userData.colorRoles[i]])){
      const px=p.getX(i)/scale+64,py=32-(p.getY(i)-centre)/scale,cx=px<64?35:93;
      const slope=cx===35?tilt:-tilt,t=(px-cx+rx)/(2*rx),lid=y-slope+2*slope*t+2*bend*t*(1-t);
      assert.ok(py>=lid-.0001,`${id}: no white above the lid`);
    }
  }
});

test('eye color recolors cached irises while preserving pupils, whites, mouths and geometry',()=>{
  const face=setup(),style={eyes:'round',mouth:'grin',skin:'tan',eyeColor:'dark'};face.apply(style);
  const mesh=face.groups.eyes.round.children[0],g=mesh.geometry,roles=Object.keys(FACE_PALETTE);
  const original=g.attributes.color.array.slice(),mouth=face.groups.mouth.grin.children[0].geometry.attributes.color.array.slice();
  for(const color of Object.keys(GOLFER_EYE_COLORS)){
    face.apply({...style,eyeColor:color});assert.equal(face.groups.eyes.round.children[0].geometry,g);
    const colors=g.attributes.color;
    for(let i=0;i<colors.count;i++)if(roles[g.userData.colorRoles[i]]!=='iris')for(let c=0;c<3;c++)assert.equal(colors.array[i*3+c],original[i*3+c]);
    assert.deepEqual(face.groups.mouth.grin.children[0].geometry.attributes.color.array,mouth);
    assert.ok(expressionSvg('eyes','round',{eyeColor:color}).includes(GOLFER_EYE_COLORS[color]));
    if(color!=='dark')assert.ok(colors.array.some((v,i)=>v!==original[i]),`${color} visibly changes the iris`);
  }
});

test('bloodshot eyes and all eye colors save and old saves retain dark eyes',()=>{
  let stored;const storage={getItem:()=>stored,setItem:(_,value)=>stored=value};
  for(const eyeColor of Object.keys(GOLFER_EYE_COLORS)){
    saveStickStyle(storage,{eyes:'bloodshot',eyeColor,skin:'brown'});
    assert.equal(readStickStyle(storage).eyes,'bloodshot');assert.equal(readStickStyle(storage).eyeColor,eyeColor);
  }
  assert.equal(cleanStickStyle({eyeColor:'invalid'}).eyeColor,'dark');
  stored=JSON.stringify({eyes:'mellow',skin:'tan'});assert.equal(readStickStyle(storage).eyeColor,'dark');
  const face=setup();face.apply({eyes:'bloodshot',skin:'tan'});
  const g=face.groups.eyes.bloodshot.children[0].geometry,roles=Object.keys(FACE_PALETTE);
  assert.ok(g.userData.colorRoles.some(i=>roles[i]==='vein'));
  assert.ok(g.userData.colorRoles.some(i=>roles[i]==='bloodWhite'));
});
