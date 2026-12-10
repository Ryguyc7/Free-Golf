import test from 'node:test';
import assert from 'node:assert/strict';
import {createCourse} from '../src/course.js';
import {createReferenceScenery,REFERENCE_TREE_POSITION} from '../src/reference-tree.js';
import {grassSurfaceWeights} from '../src/grass-surface.js';
import {sceneryTurfAllowed} from '../src/ground-placement.js';

test('the special showcase tree cannot bypass fairway and tee clearance',()=>{
  const course=createCourse(undefined,'course18',{holeIndex:4}),{x,z}=REFERENCE_TREE_POSITION;
  assert.ok(grassSurfaceWeights(x,z,course.holes).rough<.5,'reproduce the tree inside the visible playing lane');
  const root=createReferenceScenery(course.terrain,course.holes,course.seed,{rocks:false});
  assert.ok(root.userData.layout.trees.every(tree=>Math.hypot(tree.x-x,tree.z-z)>.01));
});

test('all 18 final island forests keep complete tree crowns and boulders off short-cut turf',()=>{
  let checked=0;
  for(let holeIndex=0;holeIndex<18;holeIndex++){
    const {terrain,holes,seed}=createCourse(undefined,'course18',{holeIndex}),root=createReferenceScenery(terrain,holes,seed);
    const {trees,rocks}=root.userData.layout;
    assert.ok(trees.length>10,`hole ${holeIndex+1} retains a forest`);
    for(const object of [...trees,...rocks]){
      const radius=object.kind==='tree'?Math.max(...object.importedModel.clumps.map(clump=>
        (Math.hypot(clump.x,clump.z)+Math.max(clump.rx,clump.rz))*object.scale)):Math.hypot(object.rx,object.rz);
      for(const fraction of [0,.5,1])for(let i=0;i<32;i++){
        const angle=i/32*Math.PI*2,x=object.x+Math.cos(angle)*radius*fraction,z=object.z+Math.sin(angle)*radius*fraction;
        const surface=grassSurfaceWeights(x,z,holes,terrain.fairwayEnd);
        assert.ok(surface.rough>.995,`hole ${holeIndex+1}: ${object.kind} overlaps fairway, green or tee`);checked++;
      }
    }
    const geometries=new Set(),materials=new Set();root.traverse(part=>{if(part.geometry)geometries.add(part.geometry);if(part.material)materials.add(part.material);});
    for(const resource of [...geometries,...materials])resource.dispose();
  }
  assert.ok(checked>10000,'test footprints rather than only object centres');
});

test('a rock or tree on the rough side of an edge still needs room for its entire footprint',()=>{
  const hole={x:0,z:-100,radius:.16,greenScale:1,width:6,tee:{x:0,z:0},route:[{x:0,z:0},{x:0,z:-100}]};
  assert.equal(sceneryTurfAllowed({},[hole],9,-50,2),false);
  assert.equal(sceneryTurfAllowed({},[hole],12,-50,2),true);
  assert.equal(sceneryTurfAllowed({},[hole],7,0,2),false,'tee box clearance');
  assert.equal(sceneryTurfAllowed({},[hole],7,-100,2),false,'green clearance');
});
