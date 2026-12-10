import test from 'node:test';
import assert from 'node:assert/strict';
import {createCourse} from '../src/course.js';
import {createCliffRimField} from '../src/cliff-rim.js';
import {pondCliffRadius} from '../src/cliff-rock.js';
import * as THREE from 'three';
import {createCliffSurfaceField} from '../src/cliff-surface.js';

test('the Island Green keeps its entire solid bank from the putting surface to the water',()=>{
  const {terrain,holes,waterLevel}=createCourse(undefined,'course18',{holeIndex:7});
  const rim=createCliffRimField(terrain),green=holes[0];let shore=0;
  for(let dz=-13;dz<=13;dz+=.25)for(let dx=-13;dx<=13;dx+=.25){
    const x=green.x+dx,z=green.z+dz,surface=terrain.sample(x,z);
    if(surface.height<=waterLevel+.1||Math.hypot(dx,dz)<5.3)continue;
    assert.equal(rim.openingAt(x,z,surface.ny),false,'the pond cliff cutout must not punch holes in the central green island');shore++;
  }
  assert.ok(shore>1000,'check the whole sloping skirt, not only the flat green');
  assert.ok(terrain.sample(green.x,green.z).ny>.999,'the putting surface keeps its gentle grade');
  assert.ok(Math.abs(terrain.height(green.x,green.z)-green.y)<1e-6);
  for(const pond of terrain.ponds)for(let i=0;i<64;i++){
    const angle=i/64*Math.PI*2,x=pond.x+Math.cos(angle)*pond.rx*.75,z=pond.z+Math.sin(angle)*pond.rz*.75;
    assert.ok(terrain.height(x,z)<waterLevel,'the solid green still has a ring of water around it');
    assert.ok(pondCliffRadius(x,z,pond)<.85);
  }
});

test('steep island sides expose stone all around while the green stays grass even with a flat coarse slope mask',()=>{
  const {terrain,holes,waterLevel}=createCourse(undefined,'course18',{holeIndex:7}),green=holes[0];
  const geometry=new THREE.PlaneGeometry(terrain.size,terrain.size,2,2);geometry.rotateX(-Math.PI/2);
  const cliffs=createCliffSurfaceField(geometry,{...terrain,segments:2});
  assert.equal(cliffs.weight(green.x,green.z),0,'putting surface remains clear of rock');
  for(let i=0;i<64;i++){
    const angle=i/64*Math.PI*2;let exposed=0;
    for(let radius=6;radius<=12;radius+=.25){
      const x=green.x+Math.cos(angle)*radius,z=green.z+Math.sin(angle)*radius,surface=terrain.sample(x,z);
      if(surface.height<=waterLevel+.2||surface.ny>.50)continue;
      assert.equal(cliffs.weight(x,z),1,'fine bank slope overrides the grassy coarse grid');exposed++;
    }
    assert.ok(exposed>0,'stone wraps every side of the central island');
  }
  cliffs.dispose();geometry.dispose();
});
