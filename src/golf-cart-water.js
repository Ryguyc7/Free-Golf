export const CART_WATER_REPAIR_SECONDS=1.8;

// A wheel hanging over a cliff is not water damage: the cart's actual lower
// body must reach the water, as well as having submerged ground beneath it.
export function cartTouchesWater(physics,terrain,waterLevel){
  const p=physics?.position;
  return !!p&&Number.isFinite(waterLevel)&&p.y+.22<waterLevel
    &&terrain.height(p.x,p.z)<waterLevel-.12;
}

// The driving client advances the recovery. Multiplayer can request its
// authority's saved spawn when `respawn` fires, then call reset on acceptance.
export class GolfCartWaterRecovery{
  constructor(){this.reset();}
  reset(){this.broken=false;this.remaining=0;this.pending=false;}
  step(dt,physics,terrain,waterLevel,{enabled=true,driving=false}={}){
    if(!enabled||!(dt>0))return null;
    if(!this.broken){
      if(!driving||!cartTouchesWater(physics,terrain,waterLevel))return null;
      this.broken=true;this.remaining=CART_WATER_REPAIR_SECONDS;
      physics.vx=physics.vy=physics.vz=physics.speed=physics.pushTime=0;
      physics.acceleration=0;physics.steer=0;
      for(const wheel of physics.wheels){wheel.spinSpeed=0;wheel.dirt=0;}
      return 'broken';
    }
    if(this.pending)return null;
    this.remaining=Math.max(0,this.remaining-dt);
    if(this.remaining>1e-8)return null;
    this.pending=true;return 'respawn';
  }
}
