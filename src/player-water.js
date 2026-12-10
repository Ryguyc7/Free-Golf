export const WATER_TIME=10;
export const FLOAT_DEPTH=.75;
const REFILL_TIME=4;

export class PlayerWater {
  constructor(terrain,level,position,{obstacles=null,surfaceHeight=null}={}){
    this.terrain=terrain;this.level=level;this.obstacles=obstacles;this.surfaceHeight=surfaceHeight;
    this.spawn={x:position.x,z:position.z};this.safe=null;
    this.reset(position);
  }

  get enabled(){return Number.isFinite(this.level);}

  floorHeight(x,z){
    // Water is a buoyant volume, not an invisible solid platform. The actual
    // bed still supports the feet when wading through shallow water.
    return this.terrain.height(x,z);
  }

  surfaceAt(x,z){
    const surface=this.surfaceHeight?.(x,z);
    return Number.isFinite(surface)?surface:this.level;
  }

  deepAt(x,z){
    return this.enabled&&this.terrain.height(x,z)<this.surfaceAt(x,z)-FLOAT_DEPTH-.12;
  }

  floatState(position){
    if(!this.enabled)return null;
    const surface=this.surfaceAt(position.x,position.z);
    if(!this.deepAt(position.x,position.z)||position.y>surface+.1)return null;
    return {offset:surface-FLOAT_DEPTH-position.y};
  }

  isSafeShore(position){
    if(!position)return false;
    if(!this.enabled)return Number.isFinite(this.terrain.height(position.x,position.z));
    if(!groundPlacementAllowed(this.terrain,position.x,position.z,{radius:.8,maxSlope:20,waterLevel:this.level,dryHeight:.75}))return false;
    const nearby=this.obstacles?.queryBounds?.(position,position,.8)??this.obstacles??[];
    for(const object of nearby){
      const radius=object.kind==='tree'?Math.max(.35,object.radius??0):Math.hypot(object.rx??0,object.rz??0);
      if(Math.hypot(object.x-position.x,object.z-position.z)<radius+.8)return false;
    }
    return true;
  }

  rememberShore(position){
    // Recheck after moving half a metre, rather than probing the whole foot
    // clearance on every physics tick while standing on the same safe patch.
    if(this.safe&&Math.hypot(position.x-this.safe.x,position.z-this.safe.z)<.5)return;
    const ground=this.terrain.height(position.x,position.z);
    if(this.isSafeShore(position)){
      this.safe={x:position.x,y:ground,z:position.z};
    }
  }

  recoveryPosition(position){
    const origin=this.isSafeShore(this.safe)?this.safe:position;
    const drop=dryDropPosition(origin,this.terrain,this.level,{fallback:this.spawn,obstacles:this.obstacles});
    return drop?{...drop,y:this.terrain.height(drop.x,drop.z)}:null;
  }

  reset(position){
    this.remaining=1;this.wet=false;
    this.rememberShore(position);
  }

  step(dt,position,{enabled=true,grounded=true}={}){
    // The resolved feet can be supported by a cliff rock or porch above a
    // submerged terrain bed. Water contact follows the player, not that bed.
    this.wet=this.enabled&&enabled&&position.y<this.surfaceAt(position.x,position.z)-.08;
    if(!enabled)return false; // A spectator camera is not swimming.
    if(grounded)this.rememberShore(position);
    this.remaining=Math.max(0,Math.min(1,this.remaining+dt*(this.wet?-1/WATER_TIME:1/REFILL_TIME)));
    return this.wet&&this.remaining<=1e-8;
  }
}
import {groundPlacementAllowed} from './ground-placement.js';
import {dryDropPosition} from './maps.js';

