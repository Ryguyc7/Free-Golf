import {readFile,writeFile,access} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {deflateSync} from 'node:zlib';
import {createCourse} from '../src/course.js';
import {courseMapBounds,courseMapSample,courseMapColor} from '../src/course-map-raster.js';

const sources=['src/course.js','src/championship-course.js','src/terrain.js','src/pond-banks.js','src/cliff-rock.js','src/cliff-overhang.js','src/cliff-outcrops.js','src/rock-shapes.js','src/rock-pack-data.js','src/rock-surface.js','src/maps.js','src/bunkers.js','src/grass-surface.js','src/course-surfaces.js','src/cup.js','src/course-map-raster.js','scripts/bake-course-map.mjs'];
const hash=createHash('sha256');for(const path of sources)hash.update(await readFile(new URL('../'+path,import.meta.url)));
const digest=hash.digest('hex'),metadata=new URL('../src/assets/course-map-atlas.json',import.meta.url),output=new URL('../public/images/course-hole-maps.png',import.meta.url);
try{const old=JSON.parse(await readFile(metadata,'utf8'));await access(output);if(old.sourceDigest===digest){console.log('Course maps are up to date.');process.exit(0);}}catch{}
const tileWidth=320,tileHeight=144,columns=6,rows=3,width=tileWidth*columns,height=tileHeight*rows;
const pixels=Buffer.alloc((width*3+1)*height),holes=[];
for(let index=0;index<18;index++){
  const course=createCourse(undefined,'course18',{holeIndex:index}),hole=course.holes[0],bounds=courseMapBounds(course,tileWidth/tileHeight);
  const tile={x:index%columns*tileWidth,y:Math.floor(index/columns)*tileHeight,width:tileWidth,height:tileHeight};
  for(let row=0;row<tileHeight;row++)for(let col=0;col<tileWidth;col++){
    const x=bounds.minX+(col+.5)/tileWidth*(bounds.maxX-bounds.minX),z=bounds.minZ+(row+.5)/tileHeight*(bounds.maxZ-bounds.minZ);
    const color=courseMapColor(courseMapSample(course,x,z)),offset=(tile.y+row)*(width*3+1)+1+(tile.x+col)*3;
    for(let channel=0;channel<3;channel++)pixels[offset+channel]=color[channel];
  }
  holes.push({id:hole.id,name:hole.name,par:hole.par,length:Math.round(hole.length),seed:course.seed,bounds,tile,tee:{x:hole.tee.x,z:hole.tee.z},green:{x:hole.x,z:hole.z}});
}
// Small native RGB PNG encoder: one pre-baked image, no browser or dependencies.
const crcTable=Uint32Array.from({length:256},(_,n)=>{for(let bit=0;bit<8;bit++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
function chunk(type,data){const label=Buffer.from(type),length=Buffer.alloc(4),crc=Buffer.alloc(4);length.writeUInt32BE(data.length);let value=0xffffffff;for(const byte of Buffer.concat([label,data]))value=crcTable[(value^byte)&255]^(value>>>8);crc.writeUInt32BE((value^0xffffffff)>>>0);return Buffer.concat([length,label,data,crc]);}
const header=Buffer.alloc(13);header.writeUInt32BE(width,0);header.writeUInt32BE(height,4);header[8]=8;header[9]=2;
await writeFile(output,Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(pixels,{level:9})),chunk('IEND',Buffer.alloc(0))]));
await writeFile(metadata,JSON.stringify({sourceDigest:digest,width,height,holes}));
console.log(`Baked accurate terrain maps for ${holes.length} islands.`);
