import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createFoliageVisibility, foliageDistance, foliageOpacity, FOLIAGE_FADE_START, FOLIAGE_FADE_END, FOLIAGE_MIN_OPACITY } from '../src/foliage-visibility.js';

test('leaf opacity changes continuously as the camera approaches the canopy surface',()=>{
  assert.equal(foliageOpacity(FOLIAGE_FADE_START),1);
  assert.equal(foliageOpacity(Infinity),1);
  assert.equal(foliageOpacity(FOLIAGE_FADE_END),FOLIAGE_MIN_OPACITY);
  assert.equal(foliageOpacity(-1),FOLIAGE_MIN_OPACITY);
  let previous=FOLIAGE_MIN_OPACITY;
  for(let distance=FOLIAGE_FADE_END;distance<=FOLIAGE_FADE_START;distance+=.01){
    const opacity=foliageOpacity(distance);
    assert.ok(opacity>=previous&&opacity-previous<.01);
    previous=opacity;
  }
});

test('containment follows broadleaf volumes and tapered pine boughs at their own rotation and scale',()=>{
  for(const shape of [undefined,'pine']){
    const clump={shape,x:4,y:3,z:-2,rx:2,ry:1,rz:1.5,rotation:.7};
    assert.ok(foliageDistance({x:4,y:3,z:-2},clump)<0);
    assert.ok(foliageDistance({x:4,y:4.5,z:-2},clump)>.2);
    assert.ok(foliageDistance({x:10,y:3,z:-2},clump)>1);
    if(shape==='pine'){
      // A pine narrows sharply toward its tip rather than fading a whole box.
      assert.ok(foliageDistance({x:5.4,y:3.8,z:-2},clump)>0);
    }
  }
});

function fixture(){
  const root=new THREE.Group(),material=new THREE.MeshStandardMaterial({side:THREE.DoubleSide});
  const mesh=new THREE.InstancedMesh(new THREE.SphereGeometry(1,8,6),material,3);root.add(mesh);
  for(let i=0;i<3;i++)mesh.setColorAt(i,new THREE.Color(.3,.7,.5));
  const tree=(positions)=>({clumps:positions.map(([x,y,z],index)=>{
    const slot=x===10?2:index,matrix=new THREE.Matrix4().makeTranslation(x,y,z);mesh.setMatrixAt(slot,matrix);
    return {x,y,z,rx:1,ry:1,rz:1,rotation:0,mesh,index:slot,matrix};
  })});
  const trees=[tree([[0,2,0],[0,3,0]]),tree([[10,2,0]])];
  return {root,mesh,material,trees,fade:createFoliageVisibility(root,trees)};
}

test('entering leaves fades that whole tree, keeps other instances solid, and restores its original matrices on exit',()=>{
  const {root,mesh,material,trees,fade}=fixture(),point=new THREE.Vector3(0,2,0),matrix=new THREE.Matrix4();
  for(let i=0;i<60;i++)fade.update(point,1/60);
  const ghosts=root.children.filter(child=>child.name==='See-through tree leaves');
  assert.equal(ghosts.length,2);
  assert.ok(ghosts.every(ghost=>ghost.material.opacity<.09&&ghost.material.transparent&&!ghost.material.depthWrite));
  assert.ok(ghosts.every(ghost=>!ghost.castShadow));
  assert.equal(ghosts[0].material,ghosts[1].material,'clumps share one temporary material');
  assert.ok(Math.abs(ghosts[0].material.color.g-.7)<1e-6,'transparent leaves retain their tree tint');
  mesh.getMatrixAt(2,matrix);assert.deepEqual(matrix.toArray(),trees[1].clumps[0].matrix.toArray());
  assert.equal(material.opacity,1);assert.equal(material.transparent,false);
  // Detail switches also carry through to the faded tree.
  mesh.geometry=new THREE.IcosahedronGeometry(1,0);fade.update(point,1/60);
  assert.ok(ghosts.every(ghost=>ghost.geometry===mesh.geometry));
  for(let i=0;i<90;i++)fade.update(new THREE.Vector3(20,2,0),1/60);
  assert.equal(root.children.length,1);
  for(const clump of trees[0].clumps){
    mesh.getMatrixAt(clump.index,matrix);assert.deepEqual(matrix.toArray(),clump.matrix.toArray());
  }
});

test('camera containment follows a transformed scene root and includes a stable canopy-edge margin',()=>{
  const {root,fade}=fixture();root.position.set(100,5,-20);root.rotation.y=.5;
  root.updateMatrixWorld(true);
  const world=local=>new THREE.Vector3(...local).applyMatrix4(root.matrixWorld);
  fade.update(world([0,2,0]),.1);
  const ghost=root.children.find(child=>child.name==='See-through tree leaves');
  const initialOpacity=ghost.material.opacity;
  fade.update(world([1.4,2,0]),.1);
  assert.ok(ghost.material.opacity<initialOpacity,'fade remains active in the exit margin');
  fade.update(world([2,2,0]),.1);
  assert.ok(ghost.material.opacity>.1,'leaving the canopy fades it back toward solid');
});

test('leaves fade before entry, become clearer at closer distances, and recover smoothly on exit',()=>{
  const {root,fade}=fixture();
  const opacityAt=distance=>{
    const point=new THREE.Vector3(1+distance,2,0);
    for(let i=0;i<90;i++)fade.update(point,1/60);
    return root.children.find(child=>child.name==='See-through tree leaves')?.material.opacity??1;
  };
  const outer=opacityAt(2.2),middle=opacityAt(1.2),close=opacityAt(.3),inside=opacityAt(-.5);
  assert.ok(outer<1&&outer>.8,'fade starts outside the canopy');
  assert.ok(middle<outer&&middle>.3&&middle<.7);
  assert.ok(close<middle&&close<.1);
  assert.ok(Math.abs(inside-FOLIAGE_MIN_OPACITY)<1e-5);
  const point=new THREE.Vector3(20,2,0);
  fade.update(point,1/60);
  const ghost=root.children.find(child=>child.name==='See-through tree leaves');
  assert.ok(ghost.material.opacity>inside&&ghost.material.opacity<.25,'stepping away does not snap leaves back');
  for(let i=0;i<90;i++)fade.update(point,1/60);
  assert.equal(root.children.length,1,'only instanced foliage remains after restoring opacity');
});
