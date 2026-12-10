import test from 'node:test';
import assert from 'node:assert/strict';
import {treePlantingAllowed} from '../src/tree-planting.js';
import {createCourse} from '../src/course.js';
import {createSceneryLayout} from '../src/scenery.js';
import {createReferenceScenery,REFERENCE_TREE_POSITION} from '../src/reference-tree.js';

test('trees need dry turf around the trunk, not just one point above the water',()=>{
  const shore={waterLevel:0,height:(x,z)=>x>=0?4:-1,isLand:x=>x>=0};
  assert.equal(treePlantingAllowed(shore,-1,0),false);
  assert.equal(treePlantingAllowed(shore,1,0),false,'a dry trunk location on the narrow bank is not enough');
  assert.equal(treePlantingAllowed(shore,3,0),true);
  assert.equal(treePlantingAllowed({waterLevel:0,isLand:()=>true,height:()=>2},0,0),false,'low banks are also excluded');
  assert.equal(treePlantingAllowed({height:()=>-10},0,0),true,'land maps without water keep their trees');
});

test('the fixed reference tree is not forced onto the Water Lily pond bank',()=>{
  const course=createCourse(undefined,'course18',{holeIndex:1}),{x,z}=REFERENCE_TREE_POSITION;
  assert.ok(course.terrain.sample(x,z).cliffCap,'the former low bank is now covered by the cliff turf cap');
  assert.equal(treePlantingAllowed(course.terrain,x,z),false,'filling the bank must not allow a tree on the overhang');
  const forest=createReferenceScenery(course.terrain,course.holes,course.seed,{rocks:false});
  const trees=forest.userData.layout.trees;
  assert.ok(trees.length>25,'the dry hillside forest remains');
  assert.ok(trees.every(tree=>Math.hypot(tree.x-x,tree.z-z)>.001),'remove the forced pond tree');
  assert.ok(trees.every(tree=>tree.y>course.waterLevel+3));
});

test('seeded trees and rocks on all 18 islands keep cliff faces and lower banks clear',()=>{
  for(let holeIndex=0;holeIndex<18;holeIndex++){
    const course=createCourse(undefined,'course18',{holeIndex});
    const {trees,rocks}=createSceneryLayout(course.terrain,course.holes,course.seed);
    assert.ok(trees.length>15,`hole ${holeIndex+1} retains its dry forest`);
    for(const tree of trees){
      assert.ok(tree.y>course.waterLevel+3,`hole ${holeIndex+1} has no trees down at water level`);
      assert.equal(course.terrain.isLand(tree.x,tree.z),true);
    }
    for(const object of [...trees,...rocks]){
      const radius=object.kind==='tree'?2.5:Math.hypot(object.rx,object.rz)+.35;
      for(let i=0;i<32;i++){
        const angle=i/32*Math.PI*2,x=object.x+Math.cos(angle)*radius,z=object.z+Math.sin(angle)*radius;
        assert.ok(course.terrain.sample(x,z).ny>=Math.cos(36*Math.PI/180),`hole ${holeIndex+1} object has stable ground across its footprint`);
        assert.ok(course.terrain.height(x,z)>course.waterLevel+3,`hole ${holeIndex+1} footprint stays clear of the water`);
      }
    }
    for(const rock of rocks)assert.ok(trees.every(tree=>Math.hypot(tree.x-rock.x,tree.z-rock.z)>Math.hypot(rock.rx,rock.rz)+tree.radius+.35),'rocks do not overlap tree trunks');
  }
});
