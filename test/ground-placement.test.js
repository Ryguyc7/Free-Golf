import test from 'node:test';
import assert from 'node:assert/strict';
import {groundPlacementAllowed,rockPlacementAllowed} from '../src/ground-placement.js';
import {treePlantingAllowed} from '../src/tree-planting.js';
import {dryDropPosition,WATER_DROP_CLEARANCE} from '../src/maps.js';
import {createCourse} from '../src/course.js';
import {pondCliffCoverage,cliffWeight} from '../src/cliff-surface.js';
import {createSceneryIndex} from '../src/scenery-collision.js';

test('dry cliff faces and exposed pond rock cannot host trees or boulders',()=>{
  const cliff={height:x=>20+x*2,sample:()=>({ny:1/Math.sqrt(5)})};
  assert.equal(treePlantingAllowed(cliff,0,0),false);
  assert.equal(rockPlacementAllowed(cliff,{x:0,z:0,rx:1,rz:.7}),false);
  const painted={height:()=>12,sample:()=>({ny:1}),ponds:[{x:0,z:0,rx:12,rz:15}]};
  assert.equal(groundPlacementAllowed(painted,13,0),false,'exposed rock is excluded even where the shape locally flattens');
  assert.equal(treePlantingAllowed(painted,23,0),true,'the dry forest beyond the rim remains');
});

test('the full root/rock footprint stays away from a cliff and nearby trunks',()=>{
  const edge={height:x=>x<0?20+x*2:20,sample:x=>({ny:x<0?1/Math.sqrt(5):1})};
  assert.equal(treePlantingAllowed(edge,1,0),false,'dry, level centre with its roots over the cliff');
  assert.equal(treePlantingAllowed(edge,3,0),true);
  assert.equal(rockPlacementAllowed(edge,{x:1,z:0,rx:2,rz:1}),false);
  const boulder={x:5,z:0,rx:2,rz:1};
  assert.equal(rockPlacementAllowed(edge,boulder,[{x:7,z:0,radius:.3}]),false);
  assert.equal(rockPlacementAllowed(edge,boulder,[{x:9,z:0,radius:.3}]),true);
});

test('water drops go past a dry steep bank onto level land with room for the stance',()=>{
  const terrain={size:64,waterLevel:0,height:x=>x<0?-2:x<12?1+x*1.2:15.4,
    sample:x=>({ny:x>=0&&x<12?1/Math.hypot(1,1.2):1})};
  const drop=dryDropPosition({x:-5,z:7},terrain,0);
  assert.ok(drop.x>=12+WATER_DROP_CLEARANCE);
  for(let i=0;i<32;i++){
    const angle=i/32*Math.PI*2,x=drop.x+Math.cos(angle)*WATER_DROP_CLEARANCE;
    assert.equal(terrain.sample(x).ny,1);
  }
  const obstacles=createSceneryIndex([{kind:'tree',x:drop.x,z:drop.z,radius:.4,trunkHeight:5,scale:1}]);
  const clear=dryDropPosition({x:-5,z:7},terrain,0,{obstacles});
  assert.ok(Math.hypot(clear.x-drop.x,clear.z-drop.z)>=2.4,'the ball and golfer have room beside the tree');
  assert.equal(dryDropPosition({x:0,z:0},{size:32,height:()=>10,sample:()=>({ny:.4})},0),null,'never fall back to a known unsafe cliff');
});

test('real pond recoveries land on gentle turf beyond the cliff, with a dry two-metre stance',()=>{
  for(const holeIndex of [1,7,13,16]){
    const {terrain,waterLevel}=createCourse(18072,'course18',{holeIndex});
    for(const pond of terrain.ponds){
      for(const angle of [0,1.9,4.2]){
        const splash={x:pond.x+Math.cos(angle)*pond.rx*.85,z:pond.z+Math.sin(angle)*pond.rz*.85};
        const drop=dryDropPosition(splash,terrain,waterLevel);
        assert.ok(drop,`hole ${holeIndex+1} has a safe drop`);
        for(let i=0;i<32;i++){
          const a=i/32*Math.PI*2,x=drop.x+Math.cos(a)*1.9,z=drop.z+Math.sin(a)*1.9;
          const normalY=terrain.sample(x,z).ny;
          assert.ok(normalY>=Math.cos(21*Math.PI/180));
          assert.ok(terrain.height(x,z)>waterLevel+.5);
          assert.ok(pondCliffCoverage(x,z,cliffWeight(normalY),terrain.ponds)<.01);
        }
      }
    }
  }
});
