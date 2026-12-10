import {groundPlacementAllowed,sceneryTurfAllowed} from './ground-placement.js';

const SHORE_CLEARANCE=2.5;
const DRY_HEIGHT=3;

// Check the ground around the trunk too, so trees stay up on dry turf rather
// than standing on the narrow slope between the forest and the water.
export function treePlantingAllowed(terrain,x,z,cups=null,canopyRadius=3.5){
  return sceneryTurfAllowed(terrain,cups,x,z,canopyRadius)
    &&groundPlacementAllowed(terrain,x,z,{radius:SHORE_CLEARANCE,dryHeight:DRY_HEIGHT});
}
