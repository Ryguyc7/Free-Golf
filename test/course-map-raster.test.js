import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inflateSync} from 'node:zlib';
import atlas from '../src/assets/course-map-atlas.json' with {type:'json'};
import {createCourse} from '../src/course.js';
import {projectCourseMap} from '../src/course-map-raster.js';

const png=readFileSync(new URL('../public/images/course-hole-maps.png',import.meta.url)),compressed=[];
for(let offset=8;offset<png.length;){const size=png.readUInt32BE(offset);if(png.toString('ascii',offset+4,offset+8)==='IDAT')compressed.push(png.subarray(offset+8,offset+8+size));offset+=size+12;}
const pixels=inflateSync(Buffer.concat(compressed));
const colorAt=(map,point)=>{const p=projectCourseMap(point,map.bounds,map.tile.width,map.tile.height);const x=map.tile.x+Math.floor(p.x),y=map.tile.y+Math.floor(p.y),offset=y*(atlas.width*3+1)+1+x*3;return [...pixels.subarray(offset,offset+3)];};

test('all eighteen map tiles use the actual island seed, local tee, cup, par and distance',()=>{
  assert.equal(atlas.holes.length,18);assert.equal(png.readUInt32BE(16),atlas.width);assert.equal(png.readUInt32BE(20),atlas.height);
  for(const [index,map] of atlas.holes.entries()){
    const course=createCourse(undefined,'course18',{holeIndex:index}),hole=course.holes[0];
    assert.equal(map.id,hole.id);assert.equal(map.seed,course.seed);assert.equal(map.par,hole.par);assert.equal(map.length,Math.round(hole.length));
    assert.deepEqual(map.tee,{x:hole.tee.x,z:hole.tee.z});assert.deepEqual(map.green,{x:hole.x,z:hole.z});
    const sx=map.tile.width/(map.bounds.maxX-map.bounds.minX),sz=map.tile.height/(map.bounds.maxZ-map.bounds.minZ);
    assert.ok(Math.abs(sx-sz)<1e-10,'map preserves distances and shapes without stretching');
    for(const p of [map.tee,map.green]){const pixel=projectCourseMap(p,map.bounds,map.tile.width,map.tile.height);assert.ok(pixel.x>0&&pixel.x<map.tile.width&&pixel.y>0&&pixel.y<map.tile.height);}
  }
});

test('the baked maps show real putting greens, sand bunkers, ponds and the surrounding ocean',()=>{
  let bunkers=0,ponds=0;
  for(const [index,map] of atlas.holes.entries()){
    const course=createCourse(undefined,'course18',{holeIndex:index}),terrain=course.terrain;
    const [r,g,b]=colorAt(map,map.green);assert.ok(g>r&&r>b&&g>170,'putting green occupies the actual cup position');
    const ocean={x:map.bounds.minX+1,z:map.bounds.minZ+1};assert.ok(terrain.height(ocean.x,ocean.z)<course.waterLevel);
    const oceanColor=colorAt(map,ocean);assert.ok(oceanColor[2]>oceanColor[0],'water remains water beyond the actual island');
    for(const bunker of terrain.bunkers){
      if(terrain.height(bunker.x,bunker.z)<=course.waterLevel)continue;
      const [r,g,b]=colorAt(map,bunker);assert.ok(r>g&&g>b,`hole ${map.id} bunker matches the real sand position`);bunkers++;
    }
    for(const pond of terrain.ponds){
      // The centre of hole 8 is a real green island, so inspect its water ring.
      const point={x:pond.x+pond.rx*.65,z:pond.z};
      if(terrain.height(point.x,point.z)>=course.waterLevel)continue;
      const [r,,b]=colorAt(map,point);assert.ok(b>r,`hole ${map.id} pond occupies its real location`);ponds++;
    }
  }
  assert.ok(bunkers>=25);assert.ok(ponds>=3);
});
