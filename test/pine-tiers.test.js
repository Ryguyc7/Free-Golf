import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createPineGeometry } from '../src/scenery-shapes.js';

test('both pine detail levels are closed solids without open needle-card gaps',()=>{
  for(const detailed of [true,false]){
    const geometry=createPineGeometry({detailed}),positions=geometry.attributes.position,edges=new Map();
    const point=i=>new THREE.Vector3().fromBufferAttribute(positions,i);
    const key=p=>[p.x,p.y,p.z].map(v=>v.toFixed(5)).join(',');
    let volume=0;
    for(let i=0;i<positions.count;i+=3){
      const vertices=[point(i),point(i+1),point(i+2)];
      const [a,b,c]=vertices;
      assert.ok(b.clone().sub(a).cross(c.clone().sub(a)).lengthSq()>1e-8);
      volume+=a.dot(b.clone().cross(c))/6;
      for(let j=0;j<3;j++){
        const from=key(vertices[j]),to=key(vertices[(j+1)%3]);
        const edge=[from,to].sort().join('|'),entry=edges.get(edge)??{count:0,direction:0};
        entry.count++;entry.direction+=from<to?1:-1;edges.set(edge,entry);
      }
    }
    for(const edge of edges.values())assert.deepEqual(edge,{count:2,direction:0});
    assert.ok(volume>.35,'outward-facing enclosed branch clusters');
    geometry.dispose();
  }
});
