import test from 'node:test';
import assert from 'node:assert/strict';
import { forEachEnteringGrassCell } from '../src/grass-recycle.js';

test('strip recycling visits exactly the same cells as a full scan for walks, diagonals, reversals and teleports',()=>{
  const side=16;
  for(const [x,z,px,pz] of [[0,0,Infinity,Infinity],[0,0,0,0],[2,0,0,0],[-2,0,0,0],[0,3,0,0],[0,-3,0,0],
    [3,-2,0,0],[-3,2,0,0],[4,5,0,0],[-7,-5,-4,-2],[32,-40,0,0],[16,0,0,0]]){
    const expected=new Set(),actual=new Set();let calls=0;
    for(let row=0;row<side;row++)for(let col=0;col<side;col++){
      const cx=x+col-side/2,cz=z+row-side/2;
      if(cx>=px-side/2&&cx<px+side/2&&cz>=pz-side/2&&cz<pz+side/2)continue;
      expected.add(`${cx},${cz}`);
    }
    forEachEnteringGrassCell(side,x,z,px,pz,(cx,cz)=>{calls++;actual.add(`${cx},${cz}`);});
    assert.deepEqual(actual,expected);assert.equal(calls,actual.size,'diagonal strips never overlap');
  }
});
