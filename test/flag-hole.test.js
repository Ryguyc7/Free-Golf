import test from 'node:test';
import assert from 'node:assert/strict';
import { createFlagHole } from '../src/flag-hole.js';

test('flag stays attached to the pole and wind animates its free edge',()=>{
  const previousDocument=globalThis.document;
  globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>({fillRect(){},fillText(){}})})};
  try{
    const flagHole=createFlagHole();
    let cloth;flagHole.root.traverse(mesh=>{if(mesh.name==='Red number flag')cloth=mesh;});
    assert.ok(cloth);
    const vertices=cloth.geometry.attributes.position,uv=cloth.geometry.attributes.uv;
    flagHole.update(0,{x:5,z:0,speed:5},1/60);
    const before=Array.from(vertices.array);
    flagHole.update(.3,{x:5,z:0,speed:5},1/60);
    let moved=false;
    for(let i=0;i<vertices.count;i++){
      if(uv.getX(i)===0){assert.equal(vertices.getX(i),0);assert.equal(vertices.getZ(i),0);}
      else if(Math.abs(vertices.getZ(i)-before[i*3+2])>.001)moved=true;
    }
    assert.equal(moved,true);
    flagHole.update(1,{x:0,z:0,speed:0},1/60);
    const calm=Array.from(vertices.array);
    flagHole.update(10,{x:0,z:0,speed:0},1/60);
    assert.deepEqual(Array.from(vertices.array),calm);
  }finally{
    if(previousDocument===undefined)delete globalThis.document;else globalThis.document=previousDocument;
  }
});
