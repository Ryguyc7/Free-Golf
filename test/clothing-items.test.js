import test from 'node:test';
import assert from 'node:assert/strict';
import { CLOTHING_ITEMS, clothingItemId, selectClothingItem } from '../src/characters/clothing-items.js';
import { cleanStickStyle, readStickStyle, saveStickStyle } from '../src/characters/stick-style.js';

test('complete clothing items choose their cut and fabric together and keep selected colours',()=>{
  const original=cleanStickStyle({shirt:'clay',pants:'blue',skin:'brown',eyes:'happy',hat:'bucket',hatColor:'blue',outfit:'camp',shirtPattern:'argyle',pantsStyle:'classic',shortsPattern:'checks'});
  let saved;const storage={setItem:(_,value)=>saved=value,getItem:()=>saved};
  for(const [kind,items] of Object.entries(CLOTHING_ITEMS))for(const id of Object.keys(items)){
    const selected=selectClothingItem(kind,id,original);assert.equal(clothingItemId(kind,selected),id);
    for(const key of ['shirt','pants','skin','eyes','hat','hatColor'])assert.equal(selected[key],original[key]);
    for(const key of kind==='shirt'?['pantsStyle','shortsPattern']:['outfit','shirtPattern'])assert.equal(selected[key],original[key]);
    saveStickStyle(storage,selected);assert.equal(clothingItemId(kind,readStickStyle(storage)),id);
  }
});

test('changing item replaces its previous print, while recolouring leaves the complete item selected',()=>{
  let style=selectClothingItem('shirt','meadow',cleanStickStyle());
  style=selectClothingItem('shirt','club',style);assert.equal(style.outfit,'polo');assert.equal(style.shirtPattern,'solid');
  style=selectClothingItem('shorts','checked',style);
  assert.equal(clothingItemId('shorts',{...style,pants:'ochre'}),'checked');
  style=selectClothingItem('shorts','rolled',style);assert.equal(style.pantsStyle,'rolled');assert.equal(style.shortsPattern,'solid');
});

test('older custom combinations stay intact rather than being silently changed to a catalog item',()=>{
  const old=readStickStyle({getItem:()=>JSON.stringify({outfit:'camp',shirtPattern:'argyle',pantsStyle:'classic',shortsPattern:'checks',shirt:'red',pants:'blue'})});
  assert.equal(clothingItemId('shirt',old),null);assert.equal(clothingItemId('shorts',old),null);
  assert.equal(old.outfit,'camp');assert.equal(old.shirtPattern,'argyle');assert.equal(old.shortsPattern,'checks');
  assert.deepEqual(selectClothingItem('shirt','current',old),old);
});
