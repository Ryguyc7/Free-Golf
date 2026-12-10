// The follow camera can relocate the player automatically. Keep the golfer's
// ground position at impact until they choose to walk again.
export class BallDistance {
  constructor(position){this.reset(position);}

  reset(position){
    this.held=false;
    this.x=position.x;this.z=position.z;
  }

  hold(position){
    this.reset(position);
    this.held=true;
  }

  update(position,{walking=false}={}){
    if(walking)this.held=false;
    if(!this.held){this.x=position.x;this.z=position.z;}
  }

  distanceTo(ball){return Math.hypot(ball.x-this.x,ball.z-this.z);}
}
