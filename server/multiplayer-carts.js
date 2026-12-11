import {rememberCartSpawn,respawnWaterloggedCart,resetCartAtSpawn} from './golf-cart-water.js';

export function cleanCartState(value){
  if(!value||!value.position)throw new Error('Missing cart position.');
  const finite=(n,max=10000)=>{if(!Number.isFinite(n)||Math.abs(n)>max)throw new Error('Invalid cart state.');return n;};
  const state={position:{x:finite(value.position.x),y:finite(value.position.y),z:finite(value.position.z)}};
  state.waterBroken=value.waterBroken===true;
  state.respawnVersion=finite(value.respawnVersion??0,1e8);
  if(!Number.isInteger(state.respawnVersion)||state.respawnVersion<0)throw new Error('Invalid cart respawn.');
  for(const key of ['yaw','vx','vy','vz','pitch','roll','steer','speed','slip','acceleration','distance','pushTime'])state[key]=finite(value[key]??0,key==='distance'?1e8:10000);
  if(!Array.isArray(value.wheels)||value.wheels.length!==4)throw new Error('Invalid cart wheels.');
  state.wheels=value.wheels.map(w=>({y:finite(w.y),spin:finite(w.spin,1e8),spinSpeed:finite(w.spinSpeed??0),dirt:finite(w.dirt??0,1),contact:!!w.contact}));
  return state;
}
export function releasePlayerCarts(room,playerId){
  for(const cart of room.carts){
    if(cart.passengerId===playerId){cart.passengerId=null;cart.seq++;}
    if(cart.controllerId===playerId){
      if(cart.state.waterBroken&&cart.spawnState)resetCartAtSpawn(cart);
      cart.controllerId=cart.driverId=null;cart.mode=null;cart.state.vx=cart.state.vy=cart.state.vz=cart.state.speed=cart.state.pushTime=0;cart.seq++;
    }
  }
}
export function cartAction(room,player,message){
  const cart=room.carts.find(c=>c.id===message.cartId);if(!cart)throw new Error('Cart unavailable.');
  if(message.type==='cart-water-reset')return respawnWaterloggedCart(room,player,message.cartId);
  if(message.type==='cart-claim'){
    if(cart.state.waterBroken)throw new Error('This cart is returning to spawn.');
    if(!room.environment.cartsEnabled||!player.ready||!['lobby','playing','hole-complete'].includes(room.status))throw new Error('Carts are unavailable.');
    if(room.carts.some(c=>(c.controllerId===player.id||c.passengerId===player.id)&&
      (c!==cart||(message.mode==='ride'?c.controllerId===player.id:c.passengerId===player.id))))throw new Error('Exit your current cart first.');
    if(!player.pose||Math.hypot(player.pose.x-cart.state.position.x,player.pose.z-cart.state.position.z)>4||Math.abs(player.pose.y-cart.state.position.y)>2)throw new Error('Walk closer to the cart.');
    if(!['drive','push','ride'].includes(message.mode))throw new Error('Invalid cart controls.');
    if(message.mode==='ride'){
      if(!cart.driverId||cart.driverId===player.id)throw new Error('This cart needs a driver first.');
      if(cart.passengerId&&cart.passengerId!==player.id)throw new Error('The passenger seat is taken.');
      cart.passengerId=player.id;cart.seq++;return cart;
    }
    if(cart.controllerId&&cart.controllerId!==player.id)throw new Error('Another golfer is using this cart.');
    rememberCartSpawn(cart);
    cart.controllerId=player.id;cart.driverId=message.mode==='drive'?player.id:null;cart.mode=message.mode;cart.seq++;
  }else if(message.type==='cart-release'){
    if(cart.passengerId===player.id){cart.passengerId=null;cart.seq++;return cart;}
    if(cart.controllerId!==player.id)throw new Error('You do not control this cart.');
    const state=message.cart?cleanCartState(message.cart):cart.state;
    if(state.respawnVersion!==(cart.state.respawnVersion??0))throw new Error('That cart update was sent before respawning.');
    if(cart.state.waterBroken)state.waterBroken=true;
    cart.state=state;releasePlayerCarts(room,player.id);
  }else throw new Error('Unknown cart action.');
  return cart;
}
export function updatePlayerCart(room,player,value){
  const cart=room.carts.find(c=>c.id===value.id);
  if(!cart||cart.controllerId!==player.id)throw new Error('You do not control this cart.');
  const state=cleanCartState(value.state);
  if(state.respawnVersion!==(cart.state.respawnVersion??0))throw new Error('That cart update was sent before respawning.');
  if(cart.state.waterBroken)state.waterBroken=true;
  // Reject malformed teleports while allowing normal movement between packets.
  if(Math.hypot(state.position.x-cart.state.position.x,state.position.z-cart.state.position.z)>15)throw new Error('Cart moved too far.');
  cart.state=state;cart.seq++;return structuredClone(cart);
}
