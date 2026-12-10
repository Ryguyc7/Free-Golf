import test from 'node:test';
import assert from 'node:assert/strict';
import {publicAsset} from '../src/public-asset.js';

test('public files stay inside the hosted game directory across world URL changes',()=>{
  for(const base of ['./','/Free-Golf/'])for(const href of ['https://example.com/Free-Golf/','https://example.com/Free-Golf/?map=course18&hole=2']){
    assert.equal(new URL(publicAsset('/models/golf-cart.glb',base),href).href,'https://example.com/Free-Golf/models/golf-cart.glb');
    assert.equal(new URL(publicAsset('images/course-hole-maps.png',base),href).href,'https://example.com/Free-Golf/images/course-hole-maps.png');
  }
  assert.equal(publicAsset('models/golf-cart.glb','/'),'/'+'models/golf-cart.glb');
});
