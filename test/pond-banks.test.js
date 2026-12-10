import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {withPondBanks,createPondBankGeometry,removePondBankFaces} from '../src/pond-banks.js';
import {createCourse} from '../src/course.js';
import {pondCliffRadius} from '../src/cliff-rock.js';

function fixture(ponds=[{x:1,z:-1,rx:8,rz:9}],raw=(x,z)=>.04*x*x+.02*z*z){
  const size=80,step=2,segments=size/step,stride=segments+1;
  const geometry=new THREE.PlaneGeometry(size,size,segments,segments);geometry.rotateX(-Math.PI/2);
  const positions=geometry.attributes.position;
  for(let i=0;i<positions.count;i++)positions.setY(i,raw(positions.getX(i),positions.getZ(i)));
  geometry.computeVertexNormals();
  const sample=(x,z,out={})=>{
    const gx=(x+size/2)/step,gz=(z+size/2)/step,col=Math.floor(gx),row=Math.floor(gz),u=gx-col,v=gz-row,j=row*stride+col;
    const a=positions.getY(j),b=positions.getY(j+1),c=positions.getY(j+stride),d=positions.getY(j+stride+1);
    const sx=(u+v<=1?b-a:d-c)/step,sz=(u+v<=1?c-a:d-b)/step,inverse=1/Math.hypot(sx,1,sz);
    return Object.assign(out,{height:u+v<=1?a+(b-a)*u+(c-a)*v:d+(c-d)*(1-u)+(b-d)*(1-v),
      slopeX:sx,slopeZ:sz,nx:-sx*inverse,ny:inverse,nz:-sz*inverse});
  };
  const base={size,step,segments,ponds,sample,height:(x,z)=>sample(x,z).height};
  const terrain=withPondBanks(base,raw);
  return {geometry,base,terrain,raw};
}

test('local pond refinement resolves curved banks without increasing the whole island grid',()=>{
  const {geometry,base,terrain,raw}=fixture();
  assert.equal(terrain.segments,base.segments);assert.equal(terrain.pondBankPatches.length,1);
  let coarseError=0,fineError=0;
  for(let x=-7.9;x<8;x+=.31)for(let z=-7.9;z<8;z+=.37){
    coarseError+=Math.abs(base.height(x,z)-raw(x,z));fineError+=Math.abs(terrain.height(x,z)-raw(x,z));
  }
  assert.ok(fineError<coarseError*.15,`fine error ${fineError} versus coarse ${coarseError}`);
  assert.equal(terrain.height(30.4,25.7),base.height(30.4,25.7));
  assert.equal(withPondBanks({...base,ponds:[]},raw).sample,base.sample,'non-pond maps keep their original sampler');
  geometry.dispose();
});

test('narrow stone shoulders round off without losing their broad raised faces',()=>{
  const raw=x=>(Math.tanh((x+1.75)*8)-Math.tanh((x-1.75)*8))*.5;
  const {geometry,terrain}=fixture(undefined,raw),step=terrain.pondBankPatches[0].step;
  const change=height=>{
    const values=[];
    for(let x=-4;x<4;x+=step)values.push(Math.abs(height(x+step,0)-2*height(x,0)+height(x-step,0)));
    return Math.max(...values);
  };
  assert.ok(change(terrain.height)<change(raw)*.6,'the shoulder has smaller changes of slope between adjacent mesh edges');
  assert.ok(terrain.height(0,0)>.99,'the large stone face stays raised');
  geometry.dispose();
});

test('walking and ball contact match the visible fine triangles, including the coarse apron join',()=>{
  const {geometry,terrain}=fixture(),patch=createPondBankGeometry(terrain,geometry);
  const originalNormals=geometry.attributes.normal.array.slice();
  removePondBankFaces(geometry,terrain);
  assert.deepEqual(geometry.attributes.normal.array,originalNormals,'removing faces must preserve the surrounding lighting');
  const root=new THREE.Group(),material=new THREE.MeshBasicMaterial();
  root.add(new THREE.Mesh(geometry,material),new THREE.Mesh(patch,material));root.updateMatrixWorld(true);
  const ray=new THREE.Raycaster(),p=terrain.pondBankPatches[0];
  for(const [x,z] of [[1.23,-2.38],[-7.21,4.37],[p.minX-.01,2.37],[p.minX+.01,2.37],
    [p.maxX-.01,-3.27],[p.maxX+.01,-3.27],[3.39,p.minZ+.01],[3.39,p.maxZ-.01]]){
    ray.set(new THREE.Vector3(x,100,z),new THREE.Vector3(0,-1,0));
    const hits=ray.intersectObject(root,true);
    assert.equal(hits.length,1,'there must be one terrain surface, without overlapping faces or holes');
    const sample=terrain.sample(x,z);
    assert.ok(Math.abs(hits[0].point.y-sample.height)<1e-5);
    assert.ok(Math.abs((terrain.height(x+.0001,z)-sample.height)/.0001-sample.slopeX)<1e-7);
    assert.ok(Math.abs(hits[0].face.normal.y-sample.ny)<1e-6);
  }
  for(const z of [-4,0,4]){
    const row=(z-p.minZ)/p.step,index=row*p.stride;
    const baseIndex=((z+terrain.size/2)/terrain.step)*(terrain.segments+1)+(p.minX+terrain.size/2)/terrain.step;
    for(const axis of ['X','Y','Z'])assert.ok(Math.abs(patch.attributes.normal[`get${axis}`](index)-geometry.attributes.normal[`get${axis}`](baseIndex))<1e-7);
    assert.ok(Math.abs(terrain.height(p.minX-1e-6,z)-terrain.height(p.minX+1e-6,z))<1e-5,'the apron has no step');
  }
  geometry.dispose();patch.dispose();material.dispose();
});

test('overlapping ponds share one refined surface and authored islands preserve tee and green pads',()=>{
  const {geometry,terrain}=fixture([{x:0,z:0,rx:8,rz:9},{x:8,z:0,rx:8,rz:9}]);
  assert.equal(terrain.pondBankPatches.length,1);geometry.dispose();
  const course=createCourse(18072,'course18',{holeIndex:16}),actual=course.terrain,hole=course.holes[0];
  assert.equal(actual.pondBankPatches[0].step,.25,'quarter-metre triangles resolve the curved stone joints');
  assert.ok(actual.pondBankPatches[0].heights.length<60000,'only a local bank is refined');
  assert.equal(actual.step,2);
  const pond=actual.ponds[0],bankNormals=Array.from({length:48},(_,i)=>{
    const angle=i/48*Math.PI*2;
    // The exposed edge is now a solid grass shelf above the stone layer.
    let radius=1.01;
    for(let j=0;j<5;j++)radius+=1.01-pondCliffRadius(pond.x+Math.cos(angle)*pond.rx*radius,pond.z+Math.sin(angle)*pond.rz*radius,pond);
    return actual.sample(pond.x+Math.cos(angle)*pond.rx*radius,pond.z+Math.sin(angle)*pond.rz*radius).ny;
  });
  assert.ok(bankNormals.filter(ny=>ny>.9).length>40,'the grass lip stays level rather than dipping behind rock tops');
  assert.ok(actual.sample(hole.tee.x,hole.tee.z).ny>.99999,'the tee stays level');
  const green=actual.sample(hole.x,hole.z);assert.ok(Math.hypot(green.slopeX,green.slopeZ)<.035,'the putting surface keeps its gentle grade');
});
