import test from 'node:test';
import assert from 'node:assert/strict';
import {createTitleTerrain,createTitleTreeLayout} from '../src/title-landscape.js';

test('title hills preserve the level sign clearing and have smoothly varying turf normals',()=>{
  const terrain=createTitleTerrain();
  for(const x of [-12,0,12])for(const z of [-9,-3,0,10])assert.equal(terrain.height(x,z),0);
  assert.ok(terrain.height(-46,-50)>8);assert.ok(terrain.height(48,-70)>12);
  for(let z=-160;z<=10;z+=2)for(let x=-110;x<=110;x+=2){
    const a=terrain.sample(x,z),b=terrain.sample(x+.1,z+.1);
    assert.ok(Math.abs(Math.hypot(a.nx,a.ny,a.nz)-1)<1e-10);
    assert.ok(a.ny>.8,'the landscape stays gently rolling');
    assert.ok(Math.abs(a.ny-b.ny)<.015,'no abrupt normal changes');
  }
});

test('the denser title forest sits on its hills and keeps the foreground clear',()=>{
  const terrain=createTitleTerrain(),trees=createTitleTreeLayout(terrain);
  assert.ok(trees.length>1000&&trees.length<1200);
  assert.deepEqual(trees,createTitleTreeLayout(terrain));
  for(const tree of trees){
    assert.equal(tree.y,terrain.height(tree.x,tree.z));
    assert.ok(tree.z< -9||Math.abs(tree.x)>=13);
    assert.ok(Math.abs(tree.x)<terrain.size/2&&Math.abs(tree.z)<terrain.size/2);
  }
});
