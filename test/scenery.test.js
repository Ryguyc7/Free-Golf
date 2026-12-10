import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createSceneryLayout, createCourseScenery, MAX_SCENERY_TREES } from '../src/scenery.js';
import { grassSurfaceWeights } from '../src/grass-surface.js';
import { sceneryBallContact, resolveSceneryBall, separateSceneryPlayer, createSceneryIndex } from '../src/scenery-collision.js';
import { createBall, BALL_RADIUS } from '../src/physics.js';
import { VISUAL_PRESETS, visualPresetId } from '../src/visual-presets.js';
import { treeLeafClumps, treeWoodSegments, createTrunkGeometry, createLeafGeometry, createPineGeometry, createRockGeometry, ROCK_PLANES } from '../src/scenery-shapes.js';
import { createBarkTexture } from '../src/bark-material.js';
import { rockSizeFor } from '../src/rock-shapes.js';

const terrain={seed:17,height:(x,z)=>x*.01+z*.02},cups=[{x:-80,z:-1.25,radius:.16},{x:-28,z:-18,radius:.16}];
test('imported pebbles keep their source size and every rock keeps its original proportions',()=>{
  // Dimensions from the source FBX, converted from centimetres to metres.
  assert.ok(Math.abs(rockSizeFor(9)[1]-.312062)<.00001);
  assert.ok(Math.abs(rockSizeFor(2)[0]-2.184098)<.00001);
  const {rocks}=createSceneryLayout(terrain,cups);
  for(const rock of rocks){
    const [width,height,depth]=rockSizeFor(rock.variant);
    const scales=[rock.rx*2/width,rock.ry*1.65/height,rock.rz*2/depth];
    assert.ok(Math.max(...scales)-Math.min(...scales)<1e-12,'no stretching between axes');
    assert.ok(scales[0]>=.94&&scales[0]<=1.06,'only slight uniform size variation');
    if(rock.variant===9)assert.ok(rock.ry*1.65<.34,'the small stone stays ankle-sized');
    if(rock.variant===2)assert.ok(rock.rx*2>2,'the wide boulder keeps its larger size');
  }
});
test('seeded groves stay on terrain and leave tees, fairways and greens clear',()=>{
  const layout=createSceneryLayout(terrain,cups);
  assert.deepEqual(layout,createSceneryLayout(terrain,cups));
  assert.ok(layout.trees.length>=1300&&layout.trees.length<=MAX_SCENERY_TREES&&layout.rocks.length>70);
  assert.ok(layout.trees.filter(tree=>tree.x<-310||tree.x>90||Math.abs(tree.z)>125).length>150,
    'the forest extends beyond the old planting rectangle');
  for(const species of ['pine','oak','birch'])assert.ok(layout.trees.filter(tree=>tree.species===species).length>200);
  for(const object of [...layout.trees,...layout.rocks]){
    assert.equal(object.y,terrain.height(object.x,object.z));
    assert.ok(Math.hypot(object.x,object.z+1.25)>9);
    assert.ok(cups.every(cup=>Math.hypot(object.x-cup.x,object.z-cup.z)>8));
    assert.ok(grassSurfaceWeights(object.x,object.z,cups).rough>.82);
  }
  assert.notDeepEqual(layout,createSceneryLayout(terrain,cups,18));
});

test('scenery batches contain real faceted crowns, branches and rocks with finite transforms',()=>{
  const scenery=createCourseScenery(terrain,cups),{trees,rocks}=scenery.userData.layout;
  assert.ok(scenery.children.length>10);
  const meshes=[];scenery.traverse(object=>{if(object.isInstancedMesh)meshes.push(object);});
  const count=name=>meshes.filter(mesh=>mesh.name===name).reduce((sum,mesh)=>sum+mesh.count,0);
  assert.equal(count('Tapered tree trunks'),trees.length);
  assert.equal(count('Joined tapered branches'),trees.filter(tree=>tree.species!=='pine').length*2);
  assert.equal(count('Low-poly boulders'),rocks.length);
  assert.equal(count('Layered pine boughs'),trees.filter(tree=>tree.species==='pine').length*6);
  for(const mesh of meshes){
    assert.ok(mesh.isInstancedMesh&&mesh.castShadow&&mesh.receiveShadow);
    assert.ok([...mesh.instanceMatrix.array].every(Number.isFinite));
    assert.ok(mesh.boundingSphere.radius>0&&mesh.boundingSphere.radius<65);
  }
});

test('branches join the leaning trunk and end inside foliage with varied, tapered widths',()=>{
  const layout=createSceneryLayout(terrain,cups);
  for(const tree of layout.trees){
    const segments=treeWoodSegments(tree),trunk=segments[0],axis=trunk.to.clone().sub(trunk.from);
    assert.equal(segments.length,tree.species==='pine'?1:3);
    for(let i=1;i<segments.length;i++){
      const branch=segments[i],offset=branch.from.clone().sub(trunk.from),t=offset.dot(axis)/axis.lengthSq();
      assert.ok(t>.6&&t<.8);
      assert.ok(branch.from.distanceTo(trunk.from.clone().addScaledVector(axis,t))<1e-9);
      assert.ok(branch.radius<trunk.radius*(1-.42*t));
      const crown=treeLeafClumps(tree)[i];
      assert.ok(((branch.to.x-crown.x)/crown.rx)**2+((branch.to.y-crown.y)/crown.ry)**2+((branch.to.z-crown.z)/crown.rz)**2<.25);
    }
    if(segments.length===3)assert.ok(segments[1].radius>segments[2].radius);
  }
  const widths=layout.trees.filter(tree=>tree.species==='oak').map(tree=>tree.radius/tree.scale);
  assert.ok(Math.max(...widths)-Math.min(...widths)>.1);
  const geometry=createTrunkGeometry({branch:true}),vertices=geometry.attributes.position;
  assert.ok(geometry.index.count/3<=48);
  let base=0,tip=0;
  for(let i=0;i<vertices.count;i++){
    const radius=Math.hypot(vertices.getX(i),vertices.getZ(i));
    if(vertices.getY(i)<-.49)base=Math.max(base,radius);
    if(vertices.getY(i)>.49)tip=Math.max(tip,radius);
  }
  assert.ok(tip<base*.25);geometry.dispose();
});

test('cartoon bark uses a small filtered shared texture with soft dark strokes',()=>{
  const texture=createBarkTexture(),{data,width,height}=texture.image;
  assert.ok(width<=128&&height<=256);
  let lightest=0,darkest=255;
  for(let i=0;i<data.length;i+=4){lightest=Math.max(lightest,data[i]);darkest=Math.min(darkest,data[i]);assert.equal(data[i+3],255);}
  assert.ok(lightest-darkest>40&&darkest>150);
  assert.equal(texture.magFilter,THREE.LinearFilter);
  assert.equal(texture.generateMipmaps,true);texture.dispose();
});

test('mixed forests fill the gaps between groves and remain on dry island land',()=>{
  const bounded={seed:73,height:()=>2,isLand:(x,z)=>((x+105)/210)**2+(z/115)**2<.7};
  const {trees}=createSceneryLayout(bounded,cups);
  assert.ok(trees.length>900&&trees.length<=MAX_SCENERY_TREES);
  const sectors=new Set();
  for(const tree of trees){
    assert.ok(bounded.isLand(tree.x,tree.z));
    sectors.add(`${Math.floor(tree.x/25)},${Math.floor(tree.z/25)}`);
  }
  assert.ok(sectors.size>70);
});

test('nearby obstacle queries preserve swept impacts and walking collisions across spatial cells',()=>{
  const trees=Array.from({length:100},(_,i)=>({kind:'tree',x:15.9+i*25,y:0,z:0,radius:.3,trunkHeight:5,scale:1}));
  const index=createSceneryIndex(trees),from={x:10,y:.3,z:0},to={x:20,y:.3,z:0};
  const nearby=[...index.queryBounds(from,to,.065)];
  assert.ok(nearby.includes(trees[0])&&nearby.length<5);
  const original=createBall(to.x,to.z);Object.assign(original,{y:to.y,vx:40,vy:0,vz:0,moving:true});
  const indexed={...original};
  assert.equal(resolveSceneryBall(original,from,trees,null,.25),true);
  assert.equal(resolveSceneryBall(indexed,from,index,null,.25),true);
  assert.deepEqual(indexed,original);
  const playerA=new THREE.Vector3(16,0,0),playerB=playerA.clone();
  separateSceneryPlayer(playerA,trees);separateSceneryPlayer(playerB,index);
  assert.deepEqual(playerA,playerB);
});

test('broadleaf crowns use layered faceted clusters and pines have six overlapping tapered boughs',()=>{
  const leaf=createLeafGeometry(),pine=createPineGeometry();
  for(const geometry of [leaf,pine]){
    assert.equal(geometry.type,'BufferGeometry');
    assert.ok(geometry.attributes.position.count/3<=400);
    assert.ok(geometry.attributes.position.array.every(Number.isFinite));
  }
  const tree={kind:'tree',species:'pine',x:0,y:0,z:0,scale:1,trunkHeight:7.3,radius:.23,rotation:.2,seed:.6};
  const boughs=treeLeafClumps(tree);assert.equal(boughs.length,6);
  assert.ok(boughs.every(bough=>bough.shape==='pine'));
  assert.ok(boughs[0].rx>boughs[1].rx&&boughs[1].rx>boughs[3].rx);
  for(let i=1;i<boughs.length;i++){
    assert.ok(boughs[i].rx<boughs[i-1].rx);
    assert.ok(boughs[i].y-boughs[i].ry*.59<boughs[i-1].y+boughs[i-1].ry);
  }
  const low=boughs[0];
  const hit=sceneryBallContact({x:-5,y:low.y,z:low.z},{x:5,y:low.y,z:low.z},tree);
  assert.ok(hit&&hit.kind==='leaves');
  assert.equal(sceneryBallContact({x:-5,y:10,z:0},{x:5,y:10,z:0},tree),null);
  leaf.dispose();pine.dispose();
});

test('layered foliage has varied green facets and keeps its leaf clusters at distant detail',()=>{
  const detailed=createLeafGeometry(),distant=createLeafGeometry({detailed:false});
  assert.equal(distant.attributes.position.count/3,188);
  assert.ok(detailed.attributes.position.count>distant.attributes.position.count*1.8);
  const colors=detailed.attributes.color,shades=new Set();let minimum=Infinity,maximum=-Infinity;
  for(let i=0;i<colors.count;i++){
    shades.add([colors.getX(i),colors.getY(i),colors.getZ(i)].map(value=>value.toFixed(3)).join(','));
    minimum=Math.min(minimum,colors.getY(i));maximum=Math.max(maximum,colors.getY(i));
    assert.ok(colors.getY(i)>colors.getX(i)&&colors.getY(i)>colors.getZ(i));
  }
  assert.ok(shades.size>20&&maximum-minimum>.25);
  const scenery=createCourseScenery(terrain,cups),camera=new THREE.PerspectiveCamera(),foliage=[];
  scenery.updateMatrixWorld(true);
  scenery.traverse(mesh=>{if(mesh.isInstancedMesh&&mesh.name.startsWith('Angular broadleaf crown'))foliage.push(mesh);});
  camera.position.set(10000,10,10000);camera.updateMatrixWorld();scenery.userData.updateFoliage(camera);
  assert.ok(foliage.every(mesh=>mesh.geometry.userData.foliageDetail==='distant'));
  camera.position.copy(foliage[0].boundingSphere.center);camera.updateMatrixWorld();scenery.userData.updateFoliage(camera);
  assert.equal(foliage[0].geometry.userData.foliageDetail,'layered');
  detailed.dispose();distant.dispose();
});

test('oak leaves and solid pine tiers have distinct geometry and both use distance detail',()=>{
  const oak=createLeafGeometry(),pine=createPineGeometry(),farPine=createPineGeometry({detailed:false});
  assert.equal(oak.userData.foliageSpecies,'oak');assert.equal(pine.userData.foliageSpecies,'pine');
  assert.equal(oak.attributes.position.count/3,356);
  assert.ok(pine.attributes.position.count/3*6<1600);
  assert.ok(pine.attributes.position.count>farPine.attributes.position.count);
  for(const geometry of [oak,pine,farPine]){
    for(const attribute of ['position','normal','color'])assert.ok(geometry.attributes[attribute].array.every(Number.isFinite));
    geometry.computeBoundingSphere();assert.ok(geometry.boundingSphere.radius<2);
  }
  const scenery=createCourseScenery(terrain,cups),camera=new THREE.PerspectiveCamera(),pines=[];
  scenery.updateMatrixWorld(true);scenery.traverse(mesh=>{if(mesh.name==='Layered pine boughs')pines.push(mesh);});
  assert.ok(pines.length>0&&pines.every(mesh=>mesh.material.side===THREE.DoubleSide));
  camera.position.set(10000,10,10000);camera.updateMatrixWorld();scenery.userData.updateFoliage(camera);
  assert.ok(pines.every(mesh=>mesh.geometry.userData.foliageDetail==='distant'));
  camera.position.copy(pines[0].boundingSphere.center);camera.updateMatrixWorld();scenery.userData.updateFoliage(camera);
  assert.equal(pines[0].geometry.userData.foliageDetail,'tiered');
  oak.dispose();pine.dispose();farPine.dispose();
});

test('leafy crowns stop airborne balls at their visible lobes, with clear sky above',()=>{
  const tree={kind:'tree',x:0,y:0,z:0,radius:.3,trunkHeight:4.7,scale:1,rotation:.3,seed:.5};
  const crown=treeLeafClumps(tree)[1],from={x:crown.x-5,y:crown.y,z:crown.z},to={x:crown.x+5,y:crown.y,z:crown.z};
  const contact=sceneryBallContact(from,to,tree);
  assert.ok(contact&&contact.kind==='leaves'&&contact.time<.5);
  assert.equal(sceneryBallContact({...from,y:12},{...to,y:12},tree),null);
  const ball=createBall(to.x,to.z);Object.assign(ball,{y:to.y,vx:50,vy:0,vz:0,moving:true});
  assert.ok(resolveSceneryBall(ball,from,[tree],null,.2));
  assert.ok(ball.vx<50&&Math.hypot(ball.vx,ball.vy,ball.vz)<50);
});

test('rocks have broad bevelled facets and bounce against those same planes',()=>{
  const geometry=createRockGeometry(),vertices=geometry.attributes.position;
  assert.ok(geometry.index.count/3>60&&geometry.index.count/3<=1500);
  for(const plane of ROCK_PLANES)for(let i=0;i<vertices.count;i++){
    assert.ok(vertices.getX(i)*plane.x+vertices.getY(i)*plane.y+vertices.getZ(i)*plane.z<=plane.constant+1e-6);
  }
  const rock={kind:'rock',x:2,y:1,z:-3,rx:1.4,ry:.9,rz:.8,rotation:.4};
  const from={x:rock.x-4,y:1.5,z:rock.z},to={x:rock.x+4,y:1.5,z:rock.z};
  const contact=sceneryBallContact(from,to,rock);assert.ok(contact&&contact.kind==='rock');
  assert.ok(contact.normal.x<-.5&&Number.isFinite(contact.normal.y));
  const ball=createBall(to.x,to.z);Object.assign(ball,{y:to.y,vx:40,vy:0,vz:0,moving:true});
  assert.ok(resolveSceneryBall(ball,from,[rock],null,.2));
  assert.ok(ball.vx*contact.normal.x+ball.vy*contact.normal.y+ball.vz*contact.normal.z>0);
  assert.ok(Math.hypot(ball.vx,ball.vy,ball.vz)<40);
  geometry.dispose();
});

test('fast balls bounce off trunks and boulders, with no invisible collision above a trunk',()=>{
  const tree={kind:'tree',x:0,y:0,z:0,radius:.3,trunkHeight:5};
  const from={x:-2,y:.3,z:0},to={x:2,y:.3,z:0};
  const contact=sceneryBallContact(from,to,tree);assert.ok(contact&&contact.time<.5);
  assert.equal(sceneryBallContact({...from,y:8},{...to,y:8},tree),null);
  const ball=createBall(2,0);Object.assign(ball,{y:.3,vx:40,vy:0,vz:0,moving:true});
  assert.ok(resolveSceneryBall(ball,from,[tree],null,.1));
  assert.ok(ball.vx<0&&Math.abs(ball.vx)<40&&ball.x<0&&ball.y>=BALL_RADIUS);
  const rock={kind:'rock',x:0,y:0,z:0,rx:1,ry:.8,rz:.6,rotation:.6};
  assert.ok(sceneryBallContact(from,to,rock));
  const player=new THREE.Vector3(.1,0,.1);assert.ok(separateSceneryPlayer(player,[tree]));
  assert.ok(Math.hypot(player.x,player.z)>=.58-1e-9);
});

test('Original grading preserves the existing values and Woodland is an optional separate template',()=>{
  assert.equal(visualPresetId(null),'original');assert.equal(visualPresetId('missing'),'original');
  assert.equal(visualPresetId('woodland'),'woodland');
  const original=VISUAL_PRESETS.original,woodland=VISUAL_PRESETS.woodland;
  assert.equal(original.bloom,.22);assert.equal(original.saturation,1.035);
  assert.equal(original.chromatic,0);assert.equal(original.softness,0);assert.equal(original.gain,1);
  assert.ok(woodland.softness>0&&woodland.chromatic>0&&woodland.vignette>original.vignette);
});
