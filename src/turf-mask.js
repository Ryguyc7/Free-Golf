import * as THREE from 'three';
import { TURF_TILE_CELLS, TURF_CELL_SIZE, TURF_INDEX_SIZE, TURF_ATLAS_COLUMNS } from './turf-surface.js';

const ATLAS_SIZE=TURF_TILE_CELLS*TURF_ATLAS_COLUMNS;

export function createTurfMask(surface){
  const indexData=new Uint8Array(TURF_INDEX_SIZE**2*2),maskData=new Uint8Array(ATLAS_SIZE**2);
  const indexTexture=new THREE.DataTexture(indexData,TURF_INDEX_SIZE,TURF_INDEX_SIZE,THREE.RGFormat);
  const maskTexture=new THREE.DataTexture(maskData,ATLAS_SIZE,ATLAS_SIZE,THREE.RedFormat);
  for(const texture of [indexTexture,maskTexture]){
    texture.minFilter=texture.magFilter=THREE.NearestFilter;texture.generateMipmaps=false;texture.needsUpdate=true;
  }
  const uniforms={grassTurfIndex:{value:indexTexture},grassTurfMask:{value:maskTexture},grassTurfTileCount:{value:0}};
  return {uniforms,
    refresh(keys){
      for(const key of keys){
        const tile=surface.tiles.get(key);if(!tile)continue;
        const slot=tile.slot+1,index=((tile.z+TURF_INDEX_SIZE/2)*TURF_INDEX_SIZE+tile.x+TURF_INDEX_SIZE/2)*2;
        indexData[index]=slot&255;indexData[index+1]=slot>>8;
        const x=tile.slot%TURF_ATLAS_COLUMNS*TURF_TILE_CELLS,z=Math.floor(tile.slot/TURF_ATLAS_COLUMNS)*TURF_TILE_CELLS;
        for(let row=0;row<TURF_TILE_CELLS;row++)maskData.set(tile.coverage.subarray(row*TURF_TILE_CELLS,(row+1)*TURF_TILE_CELLS),(z+row)*ATLAS_SIZE+x);
      }
      uniforms.grassTurfTileCount.value=surface.tiles.size;
      indexTexture.needsUpdate=maskTexture.needsUpdate=true;
    },
  };
}

// Reconstruct the smooth coverage field across cell and tile boundaries.
export const TURF_MASK_GLSL=`
uniform sampler2D grassTurfIndex;
uniform sampler2D grassTurfMask;
uniform int grassTurfTileCount;
const float turfCellSize=${TURF_CELL_SIZE};
int turfTileSlot(ivec2 tile){
  vec2 uv=(vec2(tile)+${TURF_INDEX_SIZE/2+.5})/${TURF_INDEX_SIZE}.0;
  if(any(lessThan(uv,vec2(0.0)))||any(greaterThan(uv,vec2(1.0))))return -1;
  vec2 bytes=floor(texture2D(grassTurfIndex,uv).rg*255.0+.5);
  return int(bytes.x+bytes.y*256.0)-1;
}
float turfCoverageCell(ivec2 cell){
  ivec2 tile=ivec2(floor(vec2(cell)/${TURF_TILE_CELLS}.0));
  int slot=turfTileSlot(tile);if(slot<0)return 0.0;
  ivec2 localCell=cell-tile*${TURF_TILE_CELLS};
  ivec2 texel=ivec2(slot%${TURF_ATLAS_COLUMNS},slot/${TURF_ATLAS_COLUMNS})*${TURF_TILE_CELLS}+localCell;
  return texture2D(grassTurfMask,(vec2(texel)+.5)/${ATLAS_SIZE}.0).r;
}
float turfCoverage(vec2 world){
  if(grassTurfTileCount==0)return 0.0;
  ivec2 homeTile=ivec2(floor(world));int homeSlot=turfTileSlot(homeTile);
  vec2 fraction=fract(world);
  if(homeSlot<0&&all(greaterThan(fraction,vec2(turfCellSize)))&&all(lessThan(fraction,vec2(1.0-turfCellSize))))return 0.0;
  vec2 grid=world/turfCellSize-.5,blend=fract(grid);
  ivec2 cell=ivec2(floor(grid));
  return mix(mix(turfCoverageCell(cell),turfCoverageCell(cell+ivec2(1,0)),blend.x),
    mix(turfCoverageCell(cell+ivec2(0,1)),turfCoverageCell(cell+ivec2(1,1)),blend.x),blend.y);
}
bool turfRemoved(vec2 world){return turfCoverage(world)>.5;}
`;
