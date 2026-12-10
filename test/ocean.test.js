import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createOcean, createOceanGeometry } from '../src/ocean.js';
import { oceanWaveHeight } from '../src/water-shading.js';

test('ocean has finer coast cells with bounded geometry and upward-facing triangles',()=>{
  const geometry=createOceanGeometry(),points=geometry.attributes.position;
  assert.ok(points.count/3<165000,'extra water detail stays within a bounded geometry budget');
  assert.equal(geometry.index,null);
  assert.ok(points.array.every(Number.isFinite));
  let coastCells=0;
  for(let i=0;i<points.count;i++){
    assert.ok(geometry.attributes.normal.getY(i)>.99);
    if(Math.abs(points.getX(i))<=512&&Math.abs(points.getZ(i))<=512)coastCells++;
  }
  assert.ok(coastCells>320000);geometry.dispose();
});

test('distant ocean facets stay compact and all detail transitions share complete edges',()=>{
  const geometry=createOceanGeometry(73),p=geometry.attributes.position,edges=new Map();
  const point=i=>[p.getX(i),p.getZ(i)];
  const boundary=(a,b)=>[-2144,1952].some(x=>a[0]===x&&b[0]===x)||[-2048,2048].some(z=>a[1]===z&&b[1]===z);
  for(let i=0;i<p.count;i+=3){
    const vertices=[point(i),point(i+1),point(i+2)],[a,b,c]=vertices;
    const twiceArea=(b[1]-a[1])*(c[0]-a[0])-(b[0]-a[0])*(c[1]-a[1]);
    const longestSquared=Math.max(...vertices.map((v,j)=>{const w=vertices[(j+1)%3];return (v[0]-w[0])**2+(v[1]-w[1])**2;}));
    assert.ok(twiceArea>0&&longestSquared/twiceArea<8,'no elongated or inverted triangles anywhere on the sea');
    for(let j=0;j<3;j++){
      const from=vertices[j],to=vertices[(j+1)%3],id=[from.join(','),to.join(',')].sort().join('|');
      const entry=edges.get(id)??{count:0,boundary:boundary(from,to)};entry.count++;edges.set(id,entry);
    }
  }
  for(const edge of edges.values())assert.equal(edge.count,edge.boundary?1:2,'no open seams between coarse and fine water');
  geometry.dispose();
});

test('rolling water waves have visible height and continuous travel',()=>{
  let movement=0;
  for(let x=-400;x<=400;x+=20)for(let time=0;time<8;time+=.25){
    const y=oceanWaveHeight(x,70,time),next=oceanWaveHeight(x,70,time+.016);
    assert.ok(Math.abs(y)<=.84+1e-9&&Math.abs(next-y)<.016);
    movement=Math.max(movement,Math.abs(oceanWaveHeight(x,70,time+2)-y));
  }
  assert.ok(movement>1);
});

test('water animates geometry without drifting pale patches while splashes follow the waves',()=>{
  const terrain={segments:1,size:1024,heights:new Float32Array([-8,-8,-8,-8])},ocean=createOcean(terrain,-6.5);
  const shader={uniforms:{},vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader};
  ocean.children[0].material.onBeforeCompile(shader);
  assert.equal(ocean.children[0].material.flatShading,false);
  assert.equal(ocean.children[0].material.side,THREE.DoubleSide);
  assert.ok(shader.fragmentShader.includes('normalize(vOceanWaveNormal)'));
  assert.ok(!shader.fragmentShader.includes('vOceanFacetTone'),'per-triangle color must not reveal the mesh');
  assert.ok(shader.fragmentShader.includes('float contactFoam='));
  assert.ok(shader.vertexShader.includes('transformed.y+=wave'));
  assert.ok(!shader.fragmentShader.includes('float laceFoam='));
  assert.ok(!shader.fragmentShader.includes('float crests='));
  assert.ok(!shader.fragmentShader.includes('reflectedSky'));
  assert.equal(ocean.children[0].receiveShadow,false);
  ocean.userData.splash(30,20);ocean.userData.update(.3);
  assert.equal(shader.uniforms.oceanTime.value,.3);
  assert.equal(ocean.userData.surfaceHeight(30,20),-6.5+oceanWaveHeight(30,20,.3));
  assert.ok(shader.fragmentShader.includes('if(!gl_FrontFacing)'));
  const rippleUniforms=ocean.children[1].userData.rippleUniforms;
  assert.equal(shader.uniforms.waterSplashAge,rippleUniforms.waterSplashAge,'water shading reads the live splash animation');
  assert.equal(shader.uniforms.waterSplashAge.value,.3);
  assert.deepEqual(shader.uniforms.waterSplashOrigin.value.toArray(),[30,20]);
  assert.ok(shader.fragmentShader.includes('if(gl_FrontFacing)outgoingLight=waterSplashRings(outgoingLight,vOceanWorld.xz)'),'rings are drawn on the top of the water, with its exact geometry and depth');
  assert.equal(ocean.children[1].getObjectByName('Splash ripple 1'),undefined,'there is no separate ring mesh for waves to clip');
  ocean.userData.update(2);assert.equal(ocean.children[1].visible,false);
  assert.equal(shader.uniforms.waterSplashAge.value,1.55);
});

test('facet tones stay constant within each triangle and vary gently between triangles',()=>{
  const geometry=createOceanGeometry(),tones=geometry.attributes.oceanFacetTone;
  assert.equal(tones.count,geometry.attributes.position.count);
  const values=new Set();
  for(let i=0;i<tones.count;i+=3){
    const tone=tones.getX(i);assert.ok(tone>=.939&&tone<=1.061);
    assert.equal(tone,tones.getX(i+1));assert.equal(tone,tones.getX(i+2));values.add(Math.round(tone*100));
  }
  assert.ok(values.size>=10);geometry.dispose();
});

test('ocean facet layout is repeatable for a map seed and changes between maps',()=>{
  const a=createOceanGeometry(31),b=createOceanGeometry(31),c=createOceanGeometry(73);
  assert.deepEqual(a.attributes.position.array,b.attributes.position.array);
  assert.deepEqual(a.attributes.oceanFacetTone.array,b.attributes.oceanFacetTone.array);
  assert.notDeepEqual(a.attributes.position.array,c.attributes.position.array);
  for(const geometry of [a,b,c])geometry.dispose();
});
