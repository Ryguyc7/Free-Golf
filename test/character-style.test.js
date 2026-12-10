import test from 'node:test';
import assert from 'node:assert/strict';
import { createGentlemanGolfer, gentlemanFaceZ } from '../src/characters/gentleman-golfer.js';
import { createGentlemanIdle } from '../src/characters/gentleman-idle.js';
import { createCharacterStyling, readCharacterStyle, saveCharacterStyle, cleanCharacterStyle, DEFAULT_CHARACTER_STYLE } from '../src/characters/character-style.js';

test('character selections survive saving and invalid saved values fall back safely',()=>{
  const values=new Map(),storage={getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value)};
  const style={eyes:'round',mouth:'grin',outfit:'forest',skin:'brown',hair:'black',hat:true};
  assert.equal(saveCharacterStyle(storage,style),true);assert.deepEqual(readCharacterStyle(storage),style);
  assert.deepEqual(cleanCharacterStyle({eyes:'bad',skin:[],hat:'yes'}),DEFAULT_CHARACTER_STYLE);
  assert.deepEqual(readCharacterStyle({getItem:()=>'{broken'}),DEFAULT_CHARACTER_STYLE);
  assert.equal(saveCharacterStyle({setItem(){throw new Error('storage blocked');}},style),false);
});

test('live changes replace the face, recolor clothes and keep the complete character breathing together',()=>{
  const character=createGentlemanGolfer(),styling=createCharacterStyling(character),idle=createGentlemanIdle(character);
  const skinBefore=character.materials.skin.color.clone(),clothesBefore=character.materials.knit.color.clone();
  styling.apply({eyes:'round',mouth:'smile',outfit:'blue',skin:'tan',hat:true});
  assert.equal(character.parts['Left eye'].getObjectByName('Left round eye').visible,true);
  assert.equal(character.parts['Left eye'].children[0].visible,false);
  assert.equal(character.parts['Left moustache'].visible,false);
  assert.equal(character.parts['Custom mouth'].getObjectByName('smile mouth').visible,true);
  const eye=character.parts['Left eye'].getObjectByName('Eye white');
  assert.ok(Math.abs(eye.position.z-gentlemanFaceZ(eye.position.x,eye.position.y)-.034)<1e-8,'eyes sit on the actual curved face');
  assert.ok(!character.materials.skin.color.equals(skinBefore));assert.ok(!character.materials.knit.color.equals(clothesBefore));
  idle.update(2);assert.equal(character.parts.Hat.visible,true);assert.equal(character.parts['Custom mouth'].parent,idle.body);
  styling.apply(DEFAULT_CHARACTER_STYLE);assert.equal(character.parts['Left moustache'].visible,true);assert.equal(character.parts.Hat.visible,false);
});
