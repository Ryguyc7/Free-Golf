// Allowances belong to the round; the saved lie belongs only to the last shot.
export function createRetryState(saved={}){
  return {
    breakfastUsed:saved?.breakfastUsed===true,
    mulliganUsed:saved?.mulliganUsed===true,
    openingTaken:saved?.openingTaken===true,
  };
}

export class ShotRetries{
  constructor(state=createRetryState()){this.state=state;this.lastShot=null;}
  clearLastShot(){this.lastShot=null;}
  recordShot(snapshot,{openingTee=false}={}){
    this.lastShot={snapshot:structuredClone(snapshot),breakfastEligible:openingTee&&!this.state.openingTaken};
    this.state.openingTaken=true;
  }
  canUse(kind){
    if(!this.lastShot)return false;
    if(kind==='breakfast')return !this.state.breakfastUsed&&this.lastShot.breakfastEligible;
    return kind==='mulligan'&&!this.state.mulliganUsed;
  }
  use(kind){
    if(!this.canUse(kind))return null;
    const snapshot=structuredClone(this.lastShot.snapshot);
    // Undoing the opening stroke with a mulligan still leaves a first tee shot
    // to play, so the two separate allowances work in either order.
    if(kind==='mulligan'&&this.lastShot.breakfastEligible)this.state.openingTaken=false;
    this.state[kind==='breakfast'?'breakfastUsed':'mulliganUsed']=true;
    this.clearLastShot();
    return snapshot;
  }
}
