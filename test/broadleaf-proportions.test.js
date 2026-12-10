import test from 'node:test';
import assert from 'node:assert/strict';
import { treeLeafClumps } from '../src/scenery-shapes.js';

test('oak and birch clusters keep leaf proportions instead of stretching them into crown shapes',()=>{
  for(const species of ['oak','birch'])for(const scale of [.74,1,1.36])for(const seed of [0,.3,.7,1]){
    const clusters=treeLeafClumps({species,scale,seed,x:0,y:0,z:0,rotation:seed*6.28});
    assert.equal(clusters.length,5);
    for(const cluster of clusters){
      assert.ok(Number.isFinite(cluster.rx)&&cluster.rx>0);
      assert.equal(cluster.rx,cluster.ry);
      assert.equal(cluster.rx,cluster.rz);
    }
    // Overlapping clusters still form a continuous crown up to the top lobe.
    const upper=clusters[4],centre=clusters[0];
    assert.ok(Math.hypot(upper.x-centre.x,upper.y-centre.y,upper.z-centre.z)<upper.rx+centre.rx);
  }
});
