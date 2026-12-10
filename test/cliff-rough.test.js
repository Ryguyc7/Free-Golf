import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {pondCliffRadius} from '../src/cliff-rock.js';
import {createCliffRoughField,applyCliffRough,pondRoughWeight} from '../src/cliff-rough.js';

function boundary(){
  const geometry=new THREE.PlaneGeometry(32,32,32,32);geometry.rotateX(-Math.PI/2);
  const p=geometry.attributes.position,n=geometry.attributes.normal;
  for(let i=0;i<p.count;i++)n.setXYZ(i,0,p.getX(i)>=0?.4:1,0);
  return geometry;
}

test('a narrow rough strip starts before the cliff and feathers into the distant fairway',()=>{
  const geometry=boundary(),field=createCliffRoughField(geometry,{size:32,segments:32});
  assert.equal(field.weight(-2,0),1);assert.equal(field.weight(-6,0),0);
  assert.ok(field.weight(-4,0)>0&&field.weight(-4,0)<1);
  let previous=0;for(let x=-7;x<=0;x+=.1){const value=field.weight(x,1.3);assert.ok(value>=previous-1e-6&&value-previous<.08);previous=value;}
  const terrain={cliffRoughWeight:field.weight};
  assert.deepEqual(applyCliffRough({rough:0,fairway:1,green:0},-2,0,terrain),{rough:1,fairway:0,green:0});
  const blended=applyCliffRough({rough:.2,fairway:.6,green:.2},-4,0,terrain);
  assert.equal(blended.green,.2);assert.ok(Math.abs(blended.rough+blended.fairway+blended.green-1)<1e-8);
  geometry.dispose();
});

test('flat fairways and protected tee/green surfaces remain unchanged',()=>{
  const geometry=new THREE.PlaneGeometry(32,32,32,32);geometry.rotateX(-Math.PI/2);
  const field=createCliffRoughField(geometry,{size:32,segments:32});
  assert.ok([...geometry.attributes.terrainCliffRough.array].every(value=>value===0));
  assert.deepEqual(applyCliffRough({rough:0,fairway:0,green:1},0,0,{cliffRoughWeight:()=>1}),{rough:0,fairway:0,green:1});
  geometry.dispose();
});

test('patches and recentered terrain sample the same rough setback, without changing terrain geometry',()=>{
  const geometry=boundary(),positions=geometry.attributes.position.array.slice(),field=createCliffRoughField(geometry,{size:32,segments:32});
  const patch=new THREE.PlaneGeometry(8,8,8,8);patch.rotateX(-Math.PI/2);field.attach(patch);
  const p=patch.attributes.position;
  for(let i=0;i<p.count;i++)assert.ok(Math.abs(patch.attributes.terrainCliffRough.getX(i)-field.weight(p.getX(i),p.getZ(i)))<1e-7);
  field.update(256,-256);assert.equal(field.weight(-2,0),0);assert.equal(field.weight(254,-256),1);
  assert.deepEqual(geometry.attributes.position.array,positions);
  geometry.dispose();patch.dispose();
});

test('ponds have a complete rough collar even on gently sloped fairway crossings',()=>{
  const geometry=new THREE.PlaneGeometry(80,80,40,40);geometry.rotateX(-Math.PI/2);
  const pond={x:3,z:-4,rx:10,rz:15},terrain={size:80,segments:40,ponds:[pond]},field=createCliffRoughField(geometry,terrain);terrain.cliffRoughWeight=field.weight;
  for(let i=0;i<32;i++){
    const angle=i/32*Math.PI*2;
    const shift=pondCliffRadius(pond.x+Math.cos(angle)*pond.rx*1.5,pond.z+Math.sin(angle)*pond.rz*1.5,pond)-1.5;
    const radius=1.35+1.5/10-shift,x=pond.x+Math.cos(angle)*pond.rx*radius,z=pond.z+Math.sin(angle)*pond.rz*radius;
    assert.equal(field.weight(x,z),1,'the full rim is rough even without a steep-slope seed');
    assert.deepEqual(applyCliffRough({rough:0,fairway:1,green:0},x,z,terrain),{rough:1,fairway:0,green:0});
    const outside=1.35+6/10-shift;assert.equal(pondRoughWeight(pond.x+Math.cos(angle)*pond.rx*outside,pond.z+Math.sin(angle)*pond.rz*outside,[pond]),0,'fairway returns beyond the collar');
  }
  const shift=pondCliffRadius(pond.x+pond.rx*1.5,pond.z,pond)-1.5;
  assert.ok(Math.abs(pondRoughWeight(pond.x+pond.rx*(1.35+4.25/10-shift),pond.z,[pond])-.5)<1e-10,'only the outer edge feathers into fairway');
  assert.deepEqual(applyCliffRough({rough:0,fairway:0,green:1},pond.x,pond.z,terrain),{rough:0,fairway:0,green:1});geometry.dispose();
});
