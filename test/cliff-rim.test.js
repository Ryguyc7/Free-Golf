import test from 'node:test';
import assert from 'node:assert/strict';
import {createCourse} from '../src/course.js';
import {createCliffRimField} from '../src/cliff-rim.js';
import {pondCliffRadius} from '../src/cliff-rock.js';

test('steep pond banks are cut away continuously without radial turf wedges',()=>{
  let checked=0;
  for(const holeIndex of [1,7,13,16]){
    const {terrain}=createCourse(18072,'course18',{holeIndex}),rim=createCliffRimField(terrain);
    const original=terrain.pondBankPatches.map(patch=>patch.heights.slice());
    for(const pond of terrain.ponds)for(let i=0;i<1536;i++){
      const angle=(i+.37)/1536*Math.PI*2-Math.PI;
      for(const target of [1.02,1.06,1.10,1.12]){
        let radius=target;
        for(let j=0;j<5;j++)radius+=target-pondCliffRadius(pond.x+Math.cos(angle)*pond.rx*radius,pond.z+Math.sin(angle)*pond.rz*radius,pond);
        const x=pond.x+Math.cos(angle)*pond.rx*radius,z=pond.z+Math.sin(angle)*pond.rz*radius;
        assert.equal(rim.openingAt(x,z,.5,2),true,'a steep backing face must never remain as a thin green strip');
        assert.equal(rim.openingAt(x,z,.5,.1),false,'the filled grass shoulder remains even when its interpolated normal tilts');
        assert.equal(rim.openingAt(x,z,1),false,'level turf at the cap remains intact');checked++;
      }
    }
    for(const pond of terrain.ponds)for(let i=0;i<96;i++){
      const angle=i/96*Math.PI*2,dx=Math.cos(angle)*pond.rx,dz=Math.sin(angle)*pond.rz;
      let radius=1.20;
      for(let j=0;j<5;j++)radius+=1.20-pondCliffRadius(pond.x+dx*radius,pond.z+dz*radius,pond);
      assert.equal(rim.openingAt(pond.x+dx*radius,pond.z+dz*radius,.5),false,'the outer turf shoulder must not be cut away behind the rocks');
    }
    terrain.pondBankPatches.forEach((patch,i)=>assert.deepEqual(patch.heights,original[i]));
    assert.deepEqual(rim.uniforms,{},'there is no discontinuous angular lookup texture');rim.dispose();
  }
  assert.ok(checked>=24000);
});

test('the backing cutout leaves other terrain and maps without ponds unchanged',()=>{
  const rim=createCliffRimField({ponds:[{x:0,z:0,rx:12,rz:15}]});
  assert.equal(rim.openingAt(40,40,.2),false);
  const empty=createCliffRimField({ponds:[]});
  assert.equal(empty.fields.length,0);assert.equal(empty.openingAt(0,0,.2),false);
  assert.deepEqual(empty.uniforms,{});empty.dispose();rim.dispose();
});

test('the upper grass shoulder remains solid instead of revealing water behind the cliff',()=>{
  let checked=0;
  for(const holeIndex of [1,7,13,16]){
    const {terrain,waterLevel}=createCourse(18072,'course18',{holeIndex});
    const rim=createCliffRimField(terrain);
    for(const pond of terrain.ponds)for(let i=0;i<180;i++)for(const target of [1.10,1.12,1.135]){
      const angle=i/180*Math.PI*2,dx=Math.cos(angle)*pond.rx,dz=Math.sin(angle)*pond.rz;
      let radius=target;
      for(let j=0;j<5;j++)radius+=target-pondCliffRadius(pond.x+dx*radius,pond.z+dz*radius,pond);
      const x=pond.x+dx*radius,z=pond.z+dz*radius,ground=terrain.sample(x,z);
      if(ground.height<waterLevel+3)continue;
      assert.equal(rim.openingAt(x,z,ground.ny),false,`the filled grass shoulder on hole ${holeIndex+1} must not be discarded`);
      checked++;
    }
  }
  assert.ok(checked>500,'keep the upper seam around all pond shapes');
});
