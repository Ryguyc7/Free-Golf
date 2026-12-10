import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createSiegeStickGolfer } from '../src/characters/siege-stick-golfer.js';
import { createStickStyling } from '../src/characters/stick-style.js';
import { golferModelHeight } from '../src/player-proportions.js';

function dressed(){
  const character=createSiegeStickGolfer(),styling=createStickStyling(character);
  styling.apply({skin:'tan',shirt:'blue',pants:'cream',outfit:'polo'});
  character.root.updateMatrixWorld(true);return {character,styling,...character.clothing};
}

test('shirt and shorts have separate solid geometry and cloth materials, with exposed skin matching the face',()=>{
  const {character,styling,shirt,shorts,collar}=dressed(),body=character.parts.body;
  for(const garment of [shirt,shorts,...collar.children]){
    assert.equal(garment.isSkinnedMesh,true);assert.equal(garment.skeleton,body.skeleton);
    assert.notEqual(garment.geometry,body.geometry);assert.notEqual(garment.material,body.material);
    assert.equal(garment.parent===character.root||garment.parent===collar,true);
    assert.ok(garment.castShadow&&garment.receiveShadow);
    garment.geometry.computeBoundingBox();
    assert.ok(garment.geometry.boundingBox.max.z-garment.geometry.boundingBox.min.z>.015,'cloth has real depth');
    const weights=garment.geometry.attributes.skinWeight;
    for(let i=0;i<weights.count;i++)assert.ok(Math.abs(weights.getX(i)+weights.getY(i)+weights.getZ(i)+weights.getW(i)-1)<1e-6);
  }
  assert.ok(body.material.color.equals(character.parts.head.material.color));
  assert.equal(shirt.material.color.getHexString(),'497d9d');assert.equal(shorts.material.color.getHexString(),'d7caa5');
  assert.equal(collar.visible,true);
  styling.apply({...styling.style,skin:'peach',outfit:'plain',pants:'forest'});
  assert.ok(body.material.color.equals(character.parts.head.material.color));assert.equal(shorts.material.color.getHexString(),'487b56');assert.equal(collar.visible,false);
  assert.equal(shirt.visible,true);assert.equal(shorts.visible,true);
});

test('garments animate with the body and duplicate seam vertices remain joined while walking and sitting',()=>{
  const {character,shirt,shorts}=dressed(),point=new THREE.Vector3();
  const rest=shorts.getVertexPosition(0,new THREE.Vector3()).clone();
  for(let i=0;i<24;i++)character.updateLocomotion(1/60,{z:-3,grounded:true});
  assert.ok(shorts.getVertexPosition(0,point).distanceTo(rest)>.002,'the shorts follow the moving hips');
  for(const seated of [false,true]){
    character.updateLocomotion(1/60,{z:seated?0:-3,grounded:true,seated});character.root.updateMatrixWorld(true);
    for(const garment of [shirt,shorts]){
      const seen=new Map(),positions=garment.geometry.attributes.position;
      for(let i=0;i<positions.count;i++){
        garment.getVertexPosition(i,point);assert.ok(point.toArray().every(Number.isFinite));
        const key=[positions.getX(i),positions.getY(i),positions.getZ(i)].map(n=>n.toFixed(6)).join(',');
        if(seen.has(key))assert.ok(point.distanceTo(seen.get(key))<.00001,'bevels and panels remain sewn together');
        else seen.set(key,point.clone());
      }
    }
  }
});

test('cached garment geometry is shared while each golfer retains independent outfit colors',()=>{
  const a=dressed(),b=dressed();assert.equal(a.shirt.geometry,b.shirt.geometry);assert.equal(a.shorts.geometry,b.shorts.geometry);
  b.styling.apply({...b.styling.style,shirt:'red',pants:'black'});
  assert.equal(a.shirt.material.color.getHexString(),'497d9d');assert.equal(a.shorts.material.color.getHexString(),'d7caa5');
  assert.notEqual(a.shirt.material,b.shirt.material);
});

test('the shirt has a closed softly rounded top instead of an open neckline',()=>{
  const {character,shirt}=dressed();
  for(const movement of [{grounded:true},{grounded:true,z:-3},{grounded:true,seated:true}]){
    character.updateLocomotion(1/60,movement);character.root.updateMatrixWorld(true);
    let top=-Infinity;
    for(let i=0;i<shirt.geometry.attributes.position.count;i++)top=Math.max(top,shirt.getVertexPosition(i,new THREE.Vector3()).y);
    const hits=[0,.04,.075].map(x=>{
      const origin=shirt.localToWorld(new THREE.Vector3(x,1.3,-.005)),direction=new THREE.Vector3(0,-1,0).transformDirection(shirt.matrixWorld);
      const hit=new THREE.Raycaster(origin,direction).intersectObject(shirt)[0];assert.ok(hit,'the top is capped across the opening');
      return shirt.worldToLocal(hit.point).y;
    });
    assert.ok(Math.abs(hits[0]-top)<.003,'the centre closes at the top rather than exposing the inside of the shirt');
    assert.ok(hits[0]>hits[2]+.004,'the top rounds gently down toward the shoulder');
  }
});

test('shorts cuffs stay fitted around the compact thighs through walking and sitting',()=>{
  const {character,shorts}=dressed(),body=character.parts.body,p=shorts.geometry.attributes.position;
  const cuffs=[];
  for(let i=0;i<p.count;i+=24)if(p.getY(i)<golferModelHeight(.365))cuffs.push(i);
  assert.ok(cuffs.length>30,'sample both complete cuff loops');
  for(const movement of [{grounded:true},{grounded:true,z:-3},{grounded:true,x:3},{grounded:true,seated:true}]){
    for(let frame=0;frame<33;frame++)character.updateLocomotion(1/60,movement);
    const skin=Array.from({length:body.geometry.attributes.position.count},(_,i)=>body.getVertexPosition(i,new THREE.Vector3()));
    for(const index of cuffs){
      const point=shorts.getVertexPosition(index,new THREE.Vector3());let distance=Infinity;
      for(const vertex of skin)distance=Math.min(distance,point.distanceToSquared(vertex));
      assert.ok(distance<.03**2,'the cuff stays against its thigh instead of flaring into the old wide stance');
    }
  }
});

test('resting shorts have level, smooth cuff openings instead of twisted hems',()=>{
  const {character,shorts}=dressed();character.updateLocomotion(1/60,{grounded:true});
  const points=Array.from({length:shorts.geometry.attributes.position.count},(_,i)=>shorts.getVertexPosition(i,new THREE.Vector3()));
  for(const side of [-1,1]){
    const leg=points.filter(point=>Math.sign(point.x)===side),bottom=Math.min(...leg.map(point=>point.y));
    assert.ok(Math.abs(bottom-golferModelHeight(.34))<1e-5,'both cuff edges finish at the intended height');
    const hem=leg.filter(point=>Math.abs(point.y-bottom)<1e-5);
    assert.ok(hem.length>96,'the complete cuff lies in one plane, rather than dipping at a few warped vertices');
    const width=Math.max(...hem.map(point=>point.x))-Math.min(...hem.map(point=>point.x));
    const depth=Math.max(...hem.map(point=>point.z))-Math.min(...hem.map(point=>point.z));
    assert.ok(Math.abs(width-depth)<.004,'the opening stays rounded around the thigh');
  }
});

test('lower shorts do not protrude beyond the leg panels and the inseam stays sewn during movement',()=>{
  const {character,styling,shorts}=dressed();
  for(const pantsStyle of ['classic','rolled']){
    styling.apply({...styling.style,pantsStyle});
    const fabric=shorts.geometry.attributes.clothPoint;
    for(let i=0;i<fabric.count;i++)if(fabric.getY(i)<.40){
      assert.ok(Math.abs(fabric.getZ(i))<.11,'the lower gusset fits inside the thigh depth instead of forming a wing');
    }
    for(const movement of [{grounded:true,z:-3},{grounded:true,x:3},{grounded:true,seated:true}]){
      for(let frame=0;frame<33;frame++)character.updateLocomotion(1/60,movement);
      const seam=new Map();let joined=0;
      for(let i=0;i<fabric.count;i++)if(Math.abs(fabric.getX(i))<1e-7){
        const key=[fabric.getY(i),fabric.getZ(i)].map(value=>Math.round(value*1e6)).join(',');
        const point=shorts.getVertexPosition(i,new THREE.Vector3());
        if(seam.has(key)){assert.ok(point.distanceTo(seam.get(key))<.00001,'the shared inseam does not tear open when legs move');joined++;}
        else seam.set(key,point);
      }
      assert.ok(joined>50);
    }
  }
});

test('the upper shorts cover the pelvis below the shirt without skin poking through the inseam',()=>{
  const {character,shorts}=dressed(),body=character.parts.body;
  character.updateLocomotion(1/60,{grounded:true});character.root.updateMatrixWorld(true);
  for(const height of [.45,.47]){
    const front=mesh=>{
      const origin=mesh.localToWorld(new THREE.Vector3(0,height,-1)),direction=new THREE.Vector3(0,0,1).transformDirection(mesh.matrixWorld);
      const hit=new THREE.Raycaster(origin,direction).intersectObject(mesh)[0];assert.ok(hit);
      return mesh.worldToLocal(hit.point).z;
    };
    assert.ok(front(shorts)<front(body)-.003,'fabric stays outside the front of the pelvis');
  }
});

test('the shorts front stays broad and smooth below the waistband instead of pinching into a crease',()=>{
  const {character,shorts}=dressed();character.updateLocomotion(1/60,{grounded:true});character.root.updateMatrixWorld(true);
  const direction=new THREE.Vector3(0,0,1).transformDirection(shorts.matrixWorld);
  const frontAt=(x,y)=>{
    const origin=shorts.localToWorld(new THREE.Vector3(x,y,-1));
    const hit=new THREE.Raycaster(origin,direction).intersectObject(shorts)[0];assert.ok(hit);
    return shorts.worldToLocal(hit.point).z;
  };
  for(const y of [.39,.41,.43,.45,.47]){
    const centre=frontAt(0,y),left=frontAt(-.02,y),right=frontAt(.02,y);
    assert.ok(centre-(left+right)/2<.005,'the centre does not form a deep V between the leg panels');
  }
});

test('joined shorts panels share smooth normals, including seams at positive and negative zero',()=>{
  const {shorts}=dressed(),p=shorts.geometry.attributes.position,n=shorts.geometry.attributes.normal,seen=new Map();
  let joins=0;
  for(let i=0;i<p.count;i++){
    const key=[p.getX(i),p.getY(i),p.getZ(i)].map(value=>Math.round(value*1e6)).join(',');
    const normal=new THREE.Vector3().fromBufferAttribute(n,i);
    if(seen.has(key)){assert.ok(normal.dot(seen.get(key))>.995,'shared panel edges have continuous lighting');joins++;}
    else seen.set(key,normal);
  }
  assert.ok(joins>1000);
});

test('the fitted shirt preserves the original body and follows its narrow rounded torso',()=>{
  const character=createSiegeStickGolfer(),body=character.parts.body;
  const originalGeometry=body.geometry,positions=originalGeometry.attributes.position.array.slice(),skinShader=body.material.onBeforeCompile;
  createStickStyling(character).apply({skin:'tan',shirt:'blue',pants:'cream'});
  assert.equal(body.geometry,originalGeometry);assert.deepEqual(body.geometry.attributes.position.array,positions);
  assert.equal(body.material.onBeforeCompile,skinShader,'the original torso remains rendered beneath the clothing');
  const shirt=character.clothing.shirt.geometry.attributes.position;
  for(const originalY of [.8,.94,1.05]){
    const y=golferModelHeight(originalY);
    const radius=attribute=>{
      let x=0,z=0;for(let i=0;i<attribute.count;i++)if(Math.abs(attribute.getY(i)-y)<.012){x=Math.max(x,Math.abs(attribute.getX(i)));z=Math.max(z,Math.abs(attribute.getZ(i)));}return {x,z};
    };
    const skin=radius(body.geometry.attributes.position),cloth=radius(shirt);
    assert.ok(cloth.x>skin.x&&cloth.x<skin.x+.028,'shirt fits over the original torso instead of adding wide shoulders');
    assert.ok(cloth.z>skin.z&&cloth.z<skin.z+.028,'the sides wrap around the body with a small fabric allowance');
  }
});
