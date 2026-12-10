import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createCourse} from '../src/course.js';
import {createGrassBlades} from '../src/grass-blades.js';
import {cliffWeight,pondCliffCoverage} from '../src/cliff-surface.js';
import {pondCliffRadius} from '../src/cliff-rock.js';

test('grass fills the gentle pond rim while the actual steep bank stays bare',()=>{
  const {terrain}=createCourse(18072,'course18',{holeIndex:1}),pond=terrain.ponds[0];
  const cliffs={weight:(x,z)=>pondCliffCoverage(x,z,cliffWeight(terrain.sample(x,z).ny),terrain.ponds)};
  const grass=createGrassBlades([{x:200,z:200,radius:0}],null,terrain,cliffs);
  const matrix=new THREE.Matrix4(),scale=new THREE.Vector3();let restored=0,bare=0;
  try{
    for(let i=0;i<grass.count;i++){
      grass.getMatrixAt(i,matrix);
      const x=matrix.elements[12],z=matrix.elements[14],radius=pondCliffRadius(x,z,pond);
      if(radius<.90||radius>1.35)continue;
      const surface=terrain.sample(x,z),height=scale.setFromMatrixScale(matrix).y;
      if(surface.cliffCap&&surface.ny>.95&&cliffs.weight(x,z)>.5){
        assert.ok(height>.16,'flat turf inside the old stone mask still has full rough blades');restored++;
      }
      if(!surface.cliffCap){assert.ok(height<.0001,'the exposed stone side receives no floating grass');bare++;}
    }
    assert.ok(restored>100,'the check covers a substantial part of the formerly bare strip');
    assert.ok(bare>100,'the exposed bank is also checked');
  }finally{grass.traverse(mesh=>{mesh.geometry?.dispose();mesh.material?.dispose();});}
});
