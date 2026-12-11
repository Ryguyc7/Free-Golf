// Capture before the first driver/pusher moves the cart. Respawn always uses
// this authority-owned snapshot, never a destination supplied by a client.
export function rememberCartSpawn(cart){
  cart.spawnState??=structuredClone(cart.state);
}

export function resetCartAtSpawn(cart){
  const respawnVersion=(cart.state.respawnVersion??0)+1;
  cart.state={...structuredClone(cart.spawnState),waterBroken:false,respawnVersion};
  cart.seq++;return cart;
}

export function respawnWaterloggedCart(room,player,cartId){
  const cart=room.carts.find(value=>value.id===cartId);
  if(!cart||!player.connected||cart.controllerId!==player.id||cart.driverId!==player.id)
    throw new Error('Only the driver can recover this cart.');
  if(!cart.state.waterBroken||!cart.spawnState)throw new Error('This cart does not need water recovery.');
  // Occupants keep their seats and follow the same authoritative respawn.
  // This also avoids leaving a passenger stranded in the water.
  return resetCartAtSpawn(cart);
}
