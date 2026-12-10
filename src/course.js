import { CUP } from './cup.js';
import { createTerrain } from './terrain.js';
import { COURSE_MAPS, courseMapId, ISLAND_WATER_LEVEL } from './maps.js';
import { withCourseBunkers } from './bunkers.js';
import { createInfiniteTerrain } from './infinite-terrain.js';
import { createHoleIslandLayout } from './championship-course.js';
import { grassSurfaceWeights } from './grass-surface.js';
import {applyCliffRough} from './cliff-rough.js';

const LAYOUT=[
  {x:-80,z:-1.25,par:3},
  {x:-28,z:-18,par:3},
  {x:-55,z:24,par:3},
  {x:-115,z:-34,par:4},
  {x:-155,z:34,par:4},
  {x:-215,z:-8,par:5},
];

export function createCourse(seed,mapId=null,{holeIndex=0,roundLength=18,roundStart=0}={}){
  // Keep the original terrain API for existing physics callers.
  const map=mapId===null?'woodland':courseMapId(mapId);
  // Reloads (including development updates) must rebuild the same course.
  // Callers can still supply a different seed to generate another layout.
  seed??=map==='course18'?18072:2731;
  if(map==='course18'){
    const count=roundLength===9?9:18,start=count===9&&roundStart===9?9:0;
    const layout=createHoleIslandLayout(holeIndex<start||holeIndex>=start+count?start:holeIndex),islandSeed=seed+layout.index*7919;
    const roundHoles=layout.roundHoles.slice(start,start+count);
    const terrain=createTerrain(islandSeed,[layout.hole],{island:true,landRadius:layout.islandRadius,
      tees:[layout.hole.tee],ponds:layout.ponds,courseHills:layout.hills,bunkers:layout.bunkers,bunkerStep:.125});
    terrain.sceneryBounds=layout.sceneryBounds;
    const holes=[{...CUP,...layout.hole,y:terrain.height(layout.hole.x,layout.hole.z)}];
    terrain.roughWeight=(x,z)=>applyCliffRough(grassSurfaceWeights(x,z,holes,terrain.fairwayEnd),x,z,terrain).rough;
    return {terrain,holes,seed:islandSeed,mapId:map,name:count===9?(start?'Back 9':'Front 9'):`${count} Hole Course`,scenery:true,waterLevel:ISLAND_WATER_LEVEL,
      round:true,holeIndex:layout.index,roundIndex:layout.index-start,roundStart:start,roundHoles,par:roundHoles.reduce((sum,hole)=>sum+hole.par,0)};
  }
  const terrain=map==='fairway'?withCourseBunkers(createInfiniteTerrain(seed)):createTerrain(seed,LAYOUT,{island:map==='island'});
  const holes=LAYOUT.map((hole,index)=>({...CUP,...hole,id:index+1,y:terrain.height(hole.x,hole.z)}));
  terrain.roughWeight=(x,z)=>applyCliffRough(terrain.fairwayOnly?{rough:0,fairway:1,green:0}:grassSurfaceWeights(x,z,holes,terrain.fairwayEnd),x,z,terrain).rough;
  return {terrain,holes,seed,mapId:map,name:COURSE_MAPS[map]?.name??'Woodland',
    scenery:map!=='fairway',waterLevel:map==='island'?ISLAND_WATER_LEVEL:null};
}
