import { GolfCart } from './golf-cart.js';
import { resolveCartBall } from './dynamic-ball-collision.js';

// Keep the existing single-driver controls while allowing either parked cart
// to be selected. The actual golfer's bag can only be stowed in one at a time.
export class GolfCartFleet{
  constructor(options){
    this.options=options;this.carts=[];this.selected=null;this.enabled=options.enabled??true;
    for(const [index,parkingSpot] of options.parkingSpots.entries()){
      const cart=new GolfCart({...options,parkingSpot,obstacles:{queryBounds:(from,to,radius)=>{
        const base=options.obstacles.queryBounds?.(from,to,radius)??options.obstacles;
        const objects=[...base];
        for(const other of this.carts){
          if(other===cart||!other.physics)continue;
          const p=other.physics.position,s=Math.sin(other.physics.yaw),c=Math.cos(other.physics.yaw);
          for(const z of [-.85,0,.85])objects.push({kind:'tree',x:p.x+s*z,z:p.z+c*z,radius:.48});
        }
        return objects;
      }}});
      cart.prompt.setAttribute('aria-label',`Drive golf cart ${index+1} (C), hold Z to push`);
      cart.hud.setAttribute('role','group');cart.hud.setAttribute('aria-label',`Golf cart ${index+1} driving controls`);
      this.carts.push(cart);
      this.setCartVisible(cart,this.enabled);
      cart.ready.then(()=>this.setCartVisible(cart,this.enabled));
    }
    this.ready=Promise.all(this.carts.map(cart=>cart.ready));
  }
  setCartVisible(cart,enabled){
    if(cart.model){cart.model.root.visible=enabled;if(!enabled)cart.model.headlights.setNightAmount(0);}
    cart.effects.visible=enabled;
    if(!enabled){cart.eligible=false;cart.pushing=false;cart.prompt.hidden=cart.hud.hidden=true;cart.effects.breakTracks();}
  }
  setEnabled(enabled){
    if(!enabled)this.exit({force:true});
    this.enabled=!!enabled;
    for(const cart of this.carts)this.setCartVisible(cart,this.enabled);
    if(!this.enabled)this.selected=null;
  }
  get occupied(){return this.enabled?this.carts.find(cart=>cart.driving):undefined;}
  get current(){return this.enabled?(this.occupied??this.selected??this.carts[0]):undefined;}
  get driving(){return !!this.occupied;}
  get physics(){return this.current?.physics;}
  get effects(){return this.current?.effects;}
  get park(){return this.current?.park;}
  nearest(){
    if(!this.enabled)return;
    const player=this.options.player.position;
    return this.carts.filter(c=>c.physics).sort((a,b)=>Math.hypot(player.x-a.physics.position.x,player.z-a.physics.position.z)-Math.hypot(player.x-b.physics.position.x,player.z-b.physics.position.z))[0];
  }
  interact(){return this.current?.interact()??false;}
  exit(options){return this.occupied?.exit(options)??true;}
  look(...args){this.occupied?.look(...args);}
  spawnNear(...args){for(const cart of this.carts)cart.spawnNear(...args);}
  step(dt,keys){if(this.enabled)for(const cart of this.carts)cart.step(dt,keys);}
  separatePlayer(position){if(this.enabled)for(const cart of this.carts)cart.separatePlayer(position);}
  resolveBall(ball,from,terrain,dt){return this.enabled?resolveCartBall(ball,from,this.carts.filter(cart=>!cart.network?.remoteController),terrain,dt):false;}
  update(dt,options){
    if(!this.enabled)return;
    this.selected=this.occupied??this.nearest();
    for(const cart of this.carts)cart.update(dt,{...options,canEnter:options.canEnter&&cart===this.selected&&!this.driving});
  }
}
