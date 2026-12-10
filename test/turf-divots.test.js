import test from 'node:test';
import assert from 'node:assert/strict';
import { CLUBS, FIXED_STEP } from '../src/physics.js';
import { TurfCutter, MAX_DIVOTS, createTurfParticle, stepTurfParticle, kickTurfParticle, turfSupportHeight } from '../src/turf-physics.js';
import { TurfDivots } from '../src/turf-divots.js';
import { TurfSurface, cutOutline, MAX_TURF_TILES, TURF_CELL_SIZE } from '../src/turf-surface.js';
import { createSodGeometry } from '../src/turf-geometry.js';
import { sodContours } from '../src/turf-geometry.js';

const stroke=(extra={})=>({from:{x:.1,y:.01,z:0},to:{x:.05,y:.005,z:0},depth:.03,canStrike:true,profile:CLUBS.iron7,dt:FIXED_STEP,...extra});

test('a moving low club tears turf once per ground contact, while idle, clean and airborne swings do not',()=>{
  for(const extra of [{canStrike:false},{depth:0},{to:{x:.1,y:.01,z:0}},{to:{x:.05,y:1,z:0}}]){
    assert.equal(new TurfCutter().sample(stroke(extra)),null);
  }
  const cutter=new TurfCutter();
  const cut=cutter.sample(stroke());assert.ok(cut);
  assert.equal(cutter.sample(stroke()),null);
  cutter.sample(stroke({depth:0,dt:.1}));
  assert.ok(cutter.sample(stroke()));
  assert.ok(new TurfCutter().sample(stroke({to:{x:.1,y:.005,z:0}})));
});

test('divot direction, size and torn soil depth follow the swing and the cup stays intact',()=>{
  const cut=input=>new TurfCutter().sample(stroke(input));
  const left=cut(),right=cut({from:{x:-.1,y:.01,z:0},to:{x:-.05,y:.005,z:0}});
  assert.ok(left.dx<0&&right.dx>0);
  assert.ok(Math.abs(left.x+right.x)<1e-12);
  const shallow=cut({depth:.006}),deep=cut({depth:.09}),slow=cut({from:{x:.055,y:.01,z:0}});
  assert.ok(deep.depth>shallow.depth&&deep.width>shallow.width&&deep.length>shallow.length);
  assert.ok(left.length>slow.length);
  assert.equal(cut({cup:{x:0,z:0,radius:.16}}),null);
});

test('normal and deep cuts stay compact, thin and finely detailed with textured sod',()=>{
  for(const depth of [.006,.03,.15]){
    const cut=new TurfCutter().sample(stroke({depth}));
    assert.ok(cut.length<=.28&&cut.width<=.13&&cut.depth<=.025);
    const impact=new TurfSurface().remove(cut);assert.ok(impact);
    for(const fragment of impact.fragments){
      const geometry=createSodGeometry(fragment,impact.heading,.015);
      assert.equal(geometry.attributes.uv.count,geometry.attributes.position.count);
      assert.ok(geometry.attributes.uv.array.every(Number.isFinite));
      geometry.dispose();
    }
  }
  assert.ok(TURF_CELL_SIZE<.008);
});

test('turf chunks launch along the swing, fall, bounce and settle without falling through the grass',()=>{
  const impact=new TurfCutter().sample(stroke());
  const piece=createTurfParticle(impact);
  assert.ok(piece.vx<0&&piece.vy>0);
  let apex=piece.y;
  for(let i=0;i<180*8;i++){
    stepTurfParticle(piece,FIXED_STEP,{x:1,z:0});apex=Math.max(apex,piece.y);
    assert.ok(piece.y>=piece.height/2+.002);
    assert.ok(piece.y>=turfSupportHeight(piece)-1e-10);
    assert.ok(Number.isFinite(piece.x+piece.y+piece.z));
  }
  assert.ok(apex>.15&&piece.bounces>0&&piece.settled);
  assert.equal(piece.vx+piece.vy+piece.vz,0);
  piece.cooldown=0;
  assert.equal(kickTurfParticle(piece,{point:{x:piece.x,y:piece.y,z:piece.z},normal:{x:1,y:0,z:0},velocity:{x:4,y:0,z:0}}),true);
  assert.ok(piece.vx>0&&piece.vy>0&&!piece.settled);
  assert.equal(kickTurfParticle(piece,{normal:{x:1,y:0,z:0},velocity:{x:4,y:0,z:0}}),false);
});

test('recessed terrain persists after stroke history and debris expire, with bounded storage',()=>{
  const turf=new TurfDivots();
  let first;
  for(let i=0;i<MAX_DIVOTS+5;i++){
    turf.resetStroke();
    const cut=turf.cut(stroke({from:{x:i+.1,y:.01,z:0},to:{x:i+.05,y:.005,z:0}}));
    assert.ok(cut);first??=cut;
  }
  assert.equal(turf.marks.length,MAX_DIVOTS);
  assert.equal(turf.uniforms.grassTurfTileCount.value,turf.surface.tiles.size);
  assert.ok(turf.surface.tiles.size<=MAX_TURF_TILES);
  assert.ok(turf.particles.length<=180);
  for(const root of turf.tileMeshes.values()){
    const positions=root.children[1].geometry.attributes.position;
    assert.ok(positions.count>0);
    for(let i=0;i<positions.count;i++)assert.ok(positions.getY(i)<0);
  }
  for(const triangle of first.triangles)assert.ok(turf.surface.depthAt(triangle.x,triangle.z,triangle.half)>0);
  turf.resetStroke();assert.equal(turf.cut(stroke()),null);
  turf.step(30,{x:0,z:0});
  assert.equal(turf.particles.length,0);
  assert.equal(turf.marks.length,MAX_DIVOTS);
});

test('repeated strikes cannot re-cut missing turf or spawn duplicate chunks',()=>{
  const turf=new TurfDivots(),first=turf.cut(stroke());assert.ok(first);
  const area=turf.surface.removedArea,particles=turf.particles.length;
  for(let i=0;i<20;i++){
    turf.resetStroke();assert.equal(turf.cut(stroke()),null);
  }
  assert.equal(turf.surface.removedArea,area);
  assert.equal(turf.particles.length,particles);
  assert.equal(turf.marks.length,1);
});

test('a partial overlap cuts exactly the remaining turf and produces smaller matching fragments',()=>{
  const impact={x:.3,z:-.2,heading:.35,dx:Math.sin(.35),dz:Math.cos(.35),length:.42,width:.22,depth:.035,speed:8,shapeSeed:1234};
  const surface=new TurfSurface(),first=surface.remove(impact);
  const overlapping={...impact,x:impact.x+.07};
  const full=new TurfSurface().remove(overlapping);
  const removed=new Set(first.triangles.map(triangle=>triangle.id));
  const expected=full.triangles.filter(triangle=>!removed.has(triangle.id));
  const partial=surface.remove(overlapping);
  assert.ok(partial&&partial.area<full.area*.8);
  assert.deepEqual(partial.triangles.map(triangle=>triangle.id).sort(),expected.map(triangle=>triangle.id).sort());
  assert.ok(Math.abs(partial.area-expected.reduce((area,triangle)=>area+triangle.area,0))<1e-12);
  assert.ok(Math.abs(partial.fragments.reduce((area,fragment)=>area+fragment.area,0)-partial.area)<1e-12);
  for(const fragment of partial.fragments){
    const geometry=createSodGeometry(fragment,partial.heading,.02),vertices=geometry.attributes.position;
    let area=0;
    const top=geometry.groups.find(group=>group.materialIndex===1);
    for(let i=top.start;i<top.start+top.count;i+=3){
      area+=Math.abs((vertices.getX(i+1)-vertices.getX(i))*(vertices.getZ(i+2)-vertices.getZ(i))-(vertices.getZ(i+1)-vertices.getZ(i))*(vertices.getX(i+2)-vertices.getX(i)))/2;
    }
    // The remembered cut remains exact; the displayed piece rounds off the
    // cell-size teeth while keeping the newly removed fragment's broad shape.
    assert.ok(area>0&&Math.abs(area-fragment.area)<fragment.area*.25+TURF_CELL_SIZE**2*4);
    geometry.dispose();
  }
  assert.equal(surface.remove(overlapping),null);
});

test('torn outlines are irregular, vary in size and preserve cuts across tile boundaries',()=>{
  const impact={x:.995,z:-1.005,heading:0,length:.4,width:.22,depth:.04,shapeSeed:123};
  const outline=cutOutline(impact);
  const radii=outline.map(point=>Math.hypot((point.x-impact.x)/(impact.width/2),(point.z-impact.z)/(impact.length/2)));
  assert.ok(Math.max(...radii)-Math.min(...radii)>.15);
  const surface=new TurfSurface(),cut=surface.remove(impact);
  assert.ok(cut.dirty.length>=2);
  for(const triangle of cut.triangles)assert.ok(surface.depthAt(triangle.x,triangle.z,triangle.half)>0);
  assert.equal(surface.remove(impact),null);
  const small=new TurfSurface().remove({...impact,length:.15,width:.09});
  assert.ok(small.area<cut.area*.3);
});

test('visible divot edges interpolate smoothly across cell and metre boundaries and stay removed',()=>{
  const surface=new TurfSurface(),impact={x:.995,z:-1.005,heading:.2,length:.24,width:.12,depth:.02,shapeSeed:73};
  const cut=surface.remove(impact);assert.ok(cut);
  assert.ok([...surface.tiles.values()].some(tile=>tile.coverage.some(value=>value>0&&value<255)));
  const centre=surface.coverageAtWorld(impact.x,impact.z);assert.ok(centre>.99);
  for(let z=impact.z-.15;z<impact.z+.15;z+=.003){
    assert.ok(Math.abs(surface.coverageAtWorld(1-1e-7,z)-surface.coverageAtWorld(1+1e-7,z))<.001);
  }
  assert.equal(surface.remove(impact),null);
  assert.equal(surface.coverageAtWorld(impact.x,impact.z),centre);
});

test('light-brown soil forms a rounded recess with fewer rounded dirt clumps',()=>{
  const turf=new TurfDivots(),cut=turf.cut(stroke());assert.ok(cut);
  assert.ok(turf.earthMaterial.color.r>.4&&turf.earthMaterial.color.g>.2);
  const dirt=turf.particles.filter(particle=>particle.state.kind==='dirt');
  assert.ok(dirt.length>=3&&dirt.length<=6);
  assert.ok(dirt.every(particle=>particle.mesh.geometry.type==='SphereGeometry'&&particle.state.size<.015));
  let shallow=false,deep=false;
  for(const root of turf.tileMeshes.values()){
    const vertices=root.children[1].geometry.attributes.position;
    for(let i=0;i<vertices.count;i++){
      shallow||=vertices.getY(i)>-.002;deep||=vertices.getY(i)<-.01;
    }
    assert.equal(root.children[0].geometry.attributes.position.count,0);
  }
  assert.ok(shallow&&deep);
});

test('flying sod has a simplified rounded silhouette, a green grass cap and a separate soil underside',()=>{
  const turf=new TurfDivots(),cut=turf.cut(stroke());
  for(const fragment of cut.fragments){
    assert.ok(sodContours(fragment).reduce((sum,loop)=>sum+loop.length,0)<45);
  }
  const sod=turf.particles.find(particle=>particle.state.kind==='sod');assert.ok(sod);
  assert.ok(sod.mesh.geometry.attributes.position.count<cut.triangles.length*12);
  const colors=sod.mesh.geometry.attributes.color;
  const cap=sod.mesh.geometry.groups.find(group=>group.materialIndex===1);
  const soil=sod.mesh.geometry.groups.find(group=>group.materialIndex===0);
  assert.ok(cap.count>0&&soil.count>0);
  for(let i=cap.start;i<cap.start+cap.count;i++){
    assert.ok(colors.getY(i)>colors.getX(i)&&colors.getY(i)>colors.getZ(i));
    assert.ok(colors.getX(i)<.8);
  }
  assert.equal(sod.mesh.material[1].vertexColors,true);
  assert.equal(sod.mesh.material[1].flatShading,false);
  const vertices=sod.mesh.geometry.attributes.position;
  assert.ok(vertices.array.every(Number.isFinite));
});
