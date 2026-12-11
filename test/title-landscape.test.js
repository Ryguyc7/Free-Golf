import test from 'node:test';
import assert from 'node:assert/strict';
import {createTitleTerrain,createTitleTreeLayout,TITLE_BUNKERS,TITLE_POND,TITLE_TEE,titlePondRadius} from '../src/title-landscape.js';
import {bunkerRadius} from '../src/bunkers.js';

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
  assert.ok(trees.length>1100&&trees.length<1300);
  assert.deepEqual(trees,createTitleTreeLayout(terrain));
  for(const tree of trees){
    assert.equal(tree.y,terrain.height(tree.x,tree.z));
    assert.ok(tree.z< -9||Math.abs(tree.x)>=13);
    assert.ok(Math.abs(tree.x)<terrain.size/2&&Math.abs(tree.z)<terrain.size/2);
    assert.ok(titlePondRadius(tree.x,tree.z)>=1.4);
    assert.ok(TITLE_BUNKERS.every(b=>bunkerRadius(tree.x,tree.z,b)>=1.5));
  }
});

test('opening hazards have smooth banks, dry clear camera corridor, and a level tee before the sign',()=>{
  const terrain=createTitleTerrain();
  assert.equal(terrain.bunkers.length,3);
  assert.ok(terrain.height(TITLE_POND.x,TITLE_POND.z)<TITLE_POND.waterLevel);
  assert.equal(terrain.sandWeight(TITLE_POND.x,TITLE_POND.z),1,'no blades through the water');
  for(const b of TITLE_BUNKERS){
    assert.ok(terrain.height(b.x,b.z)<-.3);assert.equal(terrain.sandWeight(b.x,b.z),1);
  }
  for(let z=4;z<=80;z+=.25){
    assert.ok(Math.abs(terrain.height(0,z))<1e-7,'fairway flight stays clear of hazards');
    assert.equal(terrain.sandWeight(0,z),0);
  }
  assert.ok(TITLE_TEE.z-TITLE_TEE.length/2>-3,'tee lies in front of the sign');
  assert.equal(terrain.height(TITLE_TEE.x,TITLE_TEE.z),0);
  assert.equal(terrain.sandWeight(TITLE_TEE.x,TITLE_TEE.z),1,'short tee mesh replaces tall grass');
  for(let x=TITLE_POND.x-8;x<TITLE_POND.x+8;x+=.1){
    const a=terrain.sample(x,TITLE_POND.z),b=terrain.sample(x+.01,TITLE_POND.z);
    assert.ok(Number.isFinite(a.height)&&a.ny>.65,'rounded shallow pond instead of a cliff');
    assert.ok(Math.abs(a.height-b.height)<.025,'no bank cracks or height steps');
  }
});
