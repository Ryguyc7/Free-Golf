import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createCourse} from '../src/course.js';
import {createCliffOutcropLayout,createCliffOutcrops} from '../src/cliff-outcrops.js';
import {rockTopAt} from '../src/rock-shapes.js';
import {createSceneryIndex} from '../src/scenery-collision.js';
import {dryDropPosition} from '../src/maps.js';
import {pondCliffRadius} from '../src/cliff-rock.js';
import {createCliffOverhangGeometry} from '../src/cliff-overhang.js';

test('cliffs use deterministic embedded rock formations with a small number of draw calls',()=>{
  const {terrain}=createCourse(18072,'course18',{holeIndex:1}),root=createCliffOutcrops(terrain),rocks=root.userData.obstacles;
  assert.deepEqual(rocks,createCliffOutcropLayout(terrain));
  assert.ok(rocks.length>=12&&rocks.length<=24,'a small pond uses one sparse layer, not a pile of scattered rocks');assert.ok(root.children.length<=3);
  assert.ok(new Set(rocks.map(rock=>rock.variant)).size>=2,'broad source shapes break up repeated faces');
  assert.ok(rocks.every(rock=>rock.cliff&&rock.kind==='rock'&&[rock.x,rock.y,rock.z,rock.rx,rock.ry,rock.rz].every(Number.isFinite)));
  for(const mesh of root.children){
    assert.equal(mesh.isInstancedMesh,true);assert.equal(mesh.castShadow,true);assert.equal(mesh.receiveShadow,true);
    assert.equal(mesh.material.name,'PolyOne stylized stone','the cliff shares the existing boulder finish');
    assert.ok([...mesh.instanceMatrix.array].every(Number.isFinite));
  }
  assert.equal(createCliffOutcropLayout({...terrain,ponds:[]}).length,0);
  root.userData.dispose();
});

test('visible rock tops match their collision support and water drops avoid the new formations',()=>{
  const {terrain,waterLevel}=createCourse(18072,'course18',{holeIndex:1}),root=createCliffOutcrops(terrain),rocks=root.userData.obstacles;
  root.updateMatrixWorld(true);const ray=new THREE.Raycaster();let checked=0;
  for(const point of rocks.filter((_,i)=>i%2===0)){
    let highest=-Infinity;
    for(const rock of rocks){
      const dx=point.x-rock.x,dz=point.z-rock.z,c=Math.cos(rock.rotation),s=Math.sin(rock.rotation);
      const top=rockTopAt(rock,(dx*c-dz*s)/rock.rx,(dx*s+dz*c)/rock.rz);
      if(top)highest=Math.max(highest,rock.y+rock.ry*.62+top.height*rock.ry);
    }
    ray.set(new THREE.Vector3(point.x,100,point.z),new THREE.Vector3(0,-1,0));
    const hit=ray.intersectObject(root,true)[0];assert.ok(hit);
    assert.ok(Math.abs(hit.point.y-highest)<1e-5,'walking support uses the rendered rock surfaces');checked++;
  }
  assert.ok(checked>5);
  const pond=terrain.ponds[0],drop=dryDropPosition(pond,terrain,waterLevel,{obstacles:createSceneryIndex(rocks)});
  assert.ok(drop);assert.ok(terrain.sample(drop.x,drop.z).ny>Math.cos(20*Math.PI/180));
  assert.ok(rocks.every(rock=>Math.hypot(drop.x-rock.x,drop.z-rock.z)>=Math.hypot(rock.rx,rock.rz)+2));
  root.userData.dispose();
});

test('stone and the soil return enclose every pond without relying on the hidden terrain wall',()=>{
  let checked=0;
  for(const holeIndex of [1,7,13,16]){
    const {terrain,waterLevel}=createCourse(18072,'course18',{holeIndex}),root=createCliffOutcrops(terrain);
    const overhang=createCliffOverhangGeometry(terrain),soilMaterial=new THREE.MeshBasicMaterial();
    root.add(new THREE.Mesh(overhang.soil,soilMaterial));root.updateMatrixWorld(true);
    root.add(new THREE.Mesh(overhang.top,soilMaterial));root.updateMatrixWorld(true);
    const ray=new THREE.Raycaster();
    assert.ok(root.userData.obstacles.length<=36,'larger ponds also keep a restrained rock count');
    assert.ok(root.userData.obstacles.every(rock=>rock.rx>1.5&&rock.ry>1.75&&rock.rz>.9),'no shrunken filler pebbles along the upper rim');
    for(const pond of terrain.ponds){
      for(const [offsetX,offsetZ] of [[0,0],[.25,-.25],[-.25,.25]])for(let i=0;i<180;i++){
        const angle=i*Math.PI*2/180,dx=Math.cos(angle)*pond.rx,dz=Math.sin(angle)*pond.rz;
        const cap=terrain.height(pond.x+dx*1.43,pond.z+dz*1.43);
        for(const heightFraction of [.05,.2,.45,.7]){
          ray.set(new THREE.Vector3(pond.x+offsetX*pond.rx,waterLevel+(cap-waterLevel)*heightFraction,pond.z+offsetZ*pond.rz),new THREE.Vector3(dx,0,dz).normalize());
          ray.far=Math.hypot(dx,dz)*1.8;
          assert.ok(ray.intersectObject(root,true).length,`rock face at hole ${holeIndex+1}, angle ${i}, height ${heightFraction}`);
          checked++;
        }
      }
      const drop=dryDropPosition(pond,terrain,waterLevel,{obstacles:createSceneryIndex(root.userData.obstacles)});
      assert.ok(drop,'continuous rock cladding must leave a safe water recovery');
    }
    root.userData.dispose();soilMaterial.dispose();
  }
  assert.ok(checked>8000,'off-centre views and waterline seams are checked around every pond');
});

test('all transformed cliff rock vertices stay below the surrounding grassy edge',()=>{
  for(const holeIndex of [1,7,13,16]){
    const {terrain}=createCourse(18072,'course18',{holeIndex}),root=createCliffOutcrops(terrain);
    const matrix=new THREE.Matrix4(),vertex=new THREE.Vector3();
    for(const mesh of root.children)for(let instance=0;instance<mesh.count;instance++){
      mesh.getMatrixAt(instance,matrix);
      const positions=mesh.geometry.attributes.position;
      for(let i=0;i<positions.count;i++){
        vertex.fromBufferAttribute(positions,i).applyMatrix4(matrix);
        const pond=terrain.ponds.reduce((nearest,p)=>Math.hypot((vertex.x-p.x)/p.rx,(vertex.z-p.z)/p.rz)<Math.hypot((vertex.x-nearest.x)/nearest.rx,(vertex.z-nearest.z)/nearest.rz)?p:nearest);
        const angle=Math.atan2((vertex.z-pond.z)/pond.rz,(vertex.x-pond.x)/pond.rx);
        const cap=terrain.height(pond.x+Math.cos(angle)*pond.rx*1.43,pond.z+Math.sin(angle)*pond.rz*1.43);
        assert.ok(vertex.y<=cap-.1599,'a wide slab corner must not poke above the rim');
        if(terrain.sample(vertex.x,vertex.z).cliffCap){
          assert.ok(vertex.y<=terrain.height(vertex.x,vertex.z)-.04,'the turf must cover the outer corners');
        }
      }
    }
    root.userData.dispose();
  }
});
