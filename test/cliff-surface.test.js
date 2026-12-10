import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {cliffWeight,createCliffSurfaceField,pondCliffCoverage} from '../src/cliff-surface.js';
import {createGrassBlades} from '../src/grass-blades.js';
import {pondCliffRadius} from '../src/cliff-rock.js';

function slopeMesh(slope,size=32,segments=16){
  const geometry=new THREE.PlaneGeometry(size,size,segments,segments);geometry.rotateX(-Math.PI/2);
  const p=geometry.attributes.position;for(let i=0;i<p.count;i++)p.setY(i,p.getX(i)*slope);
  geometry.computeVertexNormals();return geometry;
}

test('cliffs only cover very steep faces, leaving normal fairways and hills grassy',()=>{
  for(const angle of [0,12,25,35,45,50])assert.ok(cliffWeight(Math.cos(angle*Math.PI/180))<1e-6);
  assert.ok(cliffWeight(Math.cos(54*Math.PI/180))>.3&&cliffWeight(Math.cos(54*Math.PI/180))<.8);
  for(const angle of [58,65,80,90])assert.ok(cliffWeight(Math.cos(angle*Math.PI/180))>.999);
});

test('grass and rock read the same continuous interpolated slope, including patch meshes and recentered terrain',()=>{
  const geometry=slopeMesh(2),field=createCliffSurfaceField(geometry,{size:32,segments:16});
  for(const [x,z] of [[0,0],[-8.1,2.6],[15.99,-15.99]]){
    assert.ok(Math.abs(field.normalY(x,z)-1/Math.sqrt(5))<1e-6);assert.equal(field.weight(x,z),1);
  }
  const patch=slopeMesh(0,8,4);field.attach(patch);
  assert.ok([...patch.attributes.terrainCliffNormalY.array].every(n=>Math.abs(n-1/Math.sqrt(5))<1e-6));
  field.update(256,-256);assert.equal(field.weight(0,0),0);assert.equal(field.weight(256,-256),1);
  geometry.dispose();patch.dispose();
});

test('all grass detail layers leave steep cliff faces bare while preserving the grassy cap',()=>{
  const geometry=new THREE.PlaneGeometry(512,512,128,128);geometry.rotateX(-Math.PI/2);
  const n=geometry.attributes.normal,p=geometry.attributes.position;
  // A stable, smooth slope boundary through the middle of the grass layers.
  for(let i=0;i<n.count;i++)n.setXYZ(i,p.getX(i)<0?0:-.9,p.getX(i)<0?1:Math.sqrt(.19),0);
  const cliffs=createCliffSurfaceField(geometry,{size:512,segments:128});
  const terrain={sample:()=>({height:0,nx:0,ny:1,nz:0})},grass=createGrassBlades([{x:0,z:0,radius:0}],null,terrain,cliffs),matrix=new THREE.Matrix4();
  let bare=0,turf=0;
  grass.traverse(layer=>{
    for(let i=0;i<layer.count;i++){
      layer.getMatrixAt(i,matrix);const x=matrix.elements[12],z=matrix.elements[14],height=new THREE.Vector3().setFromMatrixScale(matrix).y;
      if(x>6&&x<250&&Math.abs(z)<250){assert.equal(height,0);bare++;}
      if(x< -8&&x> -250&&Math.abs(z)>12&&Math.abs(z)<250){assert.ok(height>.04);turf++;}
    }
    layer.geometry.dispose();layer.material.dispose();
  });
  assert.ok(bare>10000&&turf>10000);geometry.dispose();
});

test('the grassy cliff cap softens coarse grid edges without changing terrain geometry or normals',()=>{
  const geometry=slopeMesh(0,32,16),positions=geometry.attributes.position.array.slice(),normal=geometry.attributes.normal;
  for(let i=0;i<normal.count;i++)normal.setXYZ(i,geometry.attributes.position.getX(i)<0?0:-.9165,geometry.attributes.position.getX(i)<0?1:.4,0);
  const original=normal.array.slice(),field=createCliffSurfaceField(geometry,{size:32,segments:16});
  assert.equal(field.weight(-12,0),0);assert.equal(field.weight(12,0),1);
  assert.ok(field.normalY(-2,0)<1&&field.normalY(-2,0)>.6,'the cap has a smooth shoulder');
  assert.ok(field.normalY(0,0)>.4&&field.normalY(0,0)<.7,'the cliff edge blends across neighbouring grid cells');
  assert.deepEqual(geometry.attributes.position.array,positions);assert.deepEqual(normal.array,original);
  const values=geometry.attributes.terrainCliffNormalY.array.slice();field.update();assert.deepEqual(geometry.attributes.terrainCliffNormalY.array,values,'rebuilding does not progressively blur the bank');
  geometry.dispose();
});

test('cliff coverage gradients do not jump at the terrain triangle diagonals',()=>{
  const geometry=slopeMesh(0,4,2),p=geometry.attributes.position,n=geometry.attributes.normal;
  for(let i=0;i<p.count;i++){const y=p.getX(i)>1&&p.getZ(i)>1?.3:1;n.setXYZ(i,Math.sqrt(1-y*y),y,0);}
  const field=createCliffSurfaceField(geometry,{size:4,segments:2}),dx=1e-5;
  const gradient=z=>(field.normalY(.8+dx,z)-field.normalY(.8-dx,z))/(2*dx);
  assert.ok(Math.abs(gradient(1.2-dx)-gradient(1.2+dx))<1e-5,'crossing a triangle edge must not make a pointed material seam');
  assert.equal(field.uniforms.terrainCliffMap.value.image.data,geometry.attributes.terrainCliffNormalY.array);
  field.dispose();geometry.dispose();
});

test('the outer pond bank follows its rounded outcrops instead of the coarse terrain triangle normals',()=>{
  const pond={x:3,z:-2,rx:12,rz:15};
  for(let i=0;i<64;i++){
    const angle=i/64*Math.PI*2,point=r=>{
      const x=pond.x+Math.cos(angle)*pond.rx*r,z=pond.z+Math.sin(angle)*pond.rz*r;
      const warped=r-(pondCliffRadius(x,z,pond)-r);
      return [pond.x+Math.cos(angle)*pond.rx*warped,pond.z+Math.sin(angle)*pond.rz*warped];
    };
    assert.ok(Math.abs(pondCliffCoverage(...point(1.285),i%2?0:1,[pond])-.5)<1e-10,'the whole rim has the same blend even across alternating triangle slopes');
    assert.equal(pondCliffCoverage(...point(1.1),0,[pond]),1);
    assert.equal(pondCliffCoverage(...point(1.36),1,[pond]),0,'grass starts outside the curved bank');
  }
  assert.equal(pondCliffCoverage(pond.x,pond.z,.25,[pond]),.25,'the protected central island retains its own surfaces');
  assert.equal(pondCliffCoverage(100,100,.7,[pond]),.7,'unrelated cliffs keep their slope-based coverage');
});
