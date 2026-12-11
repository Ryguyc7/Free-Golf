export function networkCartState(cart){
  const p=cart.physics;if(!p)return null;
  const state={position:{...p.position},wheels:p.wheels.map(w=>({y:w.y,spin:w.spin,spinSpeed:w.spinSpeed,dirt:w.dirt??0,contact:w.contact}))};
  state.waterBroken=cart.waterRecovery?.broken??false;state.respawnVersion=cart.waterRespawnVersion??0;
  for(const key of ['yaw','vx','vy','vz','pitch','roll','steer','speed','slip','acceleration','distance','pushTime'])state[key]=p[key]??0;
  return state;
}
export function applyNetworkCart(cart,state,dt=0,snap=false){
  const p=cart.physics;if(!p||!state)return;
  const respawned=(state.respawnVersion??0)!==(cart.waterRespawnVersion??0);
  if(respawned)snap=true;
  cart.waterRespawnVersion=state.respawnVersion??0;
  if(cart.waterRecovery){
    if(!state.waterBroken)cart.waterRecovery.reset();
    else cart.waterRecovery.broken=true;
  }
  const a=snap?1:1-Math.exp(-18*dt);
  cart.syncModel();for(const collider of cart.ballColliders??[])collider.capture();
  for(const key of ['x','y','z'])p.position[key]+=(state.position[key]-p.position[key])*a;
  p.yaw+=Math.atan2(Math.sin(state.yaw-p.yaw),Math.cos(state.yaw-p.yaw))*a;
  for(const key of ['pitch','roll','steer'])p[key]+=(state[key]-p[key])*a;
  for(const key of ['vx','vy','vz','speed','slip','acceleration','distance','pushTime'])p[key]=state[key];
  p.wheels.forEach((w,i)=>{
    const target=state.wheels[i];for(const key of ['y','spin'])w[key]+=(target[key]-w[key])*a;
    Object.assign(w,{spinSpeed:target.spinSpeed,dirt:target.dirt,contact:target.contact});
    const s=Math.sin(p.yaw),c=Math.cos(p.yaw);
    w.worldX=p.position.x+c*w.x+s*w.z;w.worldZ=p.position.z-s*w.x+c*w.z;w.ground=cart.terrain.height(w.worldX,w.worldZ);
  });cart.syncModel();
  if(respawned)cart.finishWaterRecovery?.();
}
export function createMultiplayerCarts({client,fleet,holeIndex,onError=()=>{},onHorn=()=>{}}){
  const me=client.auth?.playerId,pending=new Set(),seen=new Map(),styles=new Map();let destroyed=false,initializing=false;
  const entry=id=>client.state?.carts?.find(c=>c.id===id);
  const send=(type,id,extra={})=>client.send({type,cartId:id,holeIndex,...extra});
  function release(id,cart){const value=entry(id);if(pending.has(id)||value?.controllerId!==me&&value?.passengerId!==me)return;pending.add(id);
    send('cart-release',id,value.controllerId===me?{cart:networkCartState(cart)}:{}).catch(e=>onError(e.message)).finally(()=>pending.delete(id));}
  for(const [id,cart] of fleet.carts.entries())cart.network={entering:false,
    get canRide(){const value=entry(id);return !value?.state.waterBroken&&!!value?.driverId&&value.driverId!==me&&!value.passengerId;},
    get localSeat(){return entry(id)?.passengerId===me?'passenger':'driver';},
    get blocked(){const owner=entry(id)?.controllerId;return !entry(id)||!!owner&&owner!==me&&!this.canRide;},
    get remoteDriver(){return !!entry(id)?.driverId&&entry(id).driverId!==me;},
    get remoteController(){return !!entry(id)?.controllerId&&entry(id).controllerId!==me;},
    canSimulate:()=>client.connected&&entry(id)?.controllerId===me,
    respawnFromWater(){
      if(pending.has(id)||entry(id)?.driverId!==me||!client.connected)return;
      pending.add(id);
      // Queue the damage state before the reset action, including when the
      // normal pose update was skipped while paused or busy.
      client.send({type:'update',holeIndex,pose:client.me.pose,cart:{id,state:networkCartState(cart)}})
        .then(()=>send('cart-water-reset',id)).then(()=>{
          if(!destroyed)applyNetworkCart(cart,entry(id).state,0,true);
        }).catch(e=>{cart.waterRecovery.pending=false;cart.waterRecovery.remaining=.6;onError(e.message);})
        .finally(()=>pending.delete(id));
    },
    enter(){
      if(!cart.eligible||pending.has(id)||!client.connected)return false;
      pending.add(id);send('cart-claim',id,{mode:this.canRide?'ride':'drive'}).then(()=>{
        if(destroyed||entry(id)?.driverId!==me&&entry(id)?.passengerId!==me)return;
        applyNetworkCart(cart,entry(id).state,0,true);cart.network.entering=true;cart.eligible=true;
        try{if(!cart.interact())release(id,cart);}finally{cart.network.entering=false;}
      }).catch(e=>onError(e.message)).finally(()=>pending.delete(id));return true;
    },exited:()=>release(id,cart),
  };
  const off=client.listen(event=>{if(event.type==='cart-horn'&&event.playerId!==me){const cart=fleet.carts[event.cartId];if(cart?.physics&&Math.hypot(cart.physics.position.x-fleet.options.player.position.x,cart.physics.position.z-fleet.options.player.position.z)<45)onHorn();}});
  return {
    initial:()=>fleet.carts.map(networkCartState).filter(Boolean),
    seatFor(playerId){
      const value=client.state?.carts?.find(c=>c.driverId===playerId||c.passengerId===playerId),cart=value&&fleet.carts[value.id];
      return cart?.model?{cart,passenger:value.passengerId===playerId}:null;
    },
    localUpdate(){const cart=client.state?.carts?.find(c=>c.controllerId===me);return cart&&!pending.has(cart.id)?{id:cart.id,state:networkCartState(fleet.carts[cart.id])}:null;},
    honk(){const cart=client.state?.carts?.find(c=>c.driverId===me);if(cart)send('cart-horn',cart.id).catch(()=>{});},
    update(dt,keys,active){
      if(!client.state?.carts?.length&&client.me?.ready&&client.state.hostId===me&&!initializing&&fleet.carts.every(c=>c.physics)){
        initializing=true;client.send({type:'carts-init',holeIndex,carts:fleet.carts.map(networkCartState)}).catch(e=>onError(e.message)).finally(()=>initializing=false);
      }
      for(const [id,cart] of fleet.carts.entries()){
        const value=entry(id);if(!cart.physics)continue;
        if(!value){cart.eligible=false;continue;}
        const local=value.controllerId===me&&client.connected;
        const seated=value.driverId===me||value.passengerId===me;
        if(seated&&!cart.driving&&!seen.has(id)&&!pending.has(id)){
          applyNetworkCart(cart,value.state,0,true);cart.network.entering=true;cart.eligible=true;
          try{cart.interact();}finally{cart.network.entering=false;}
        }
        if(cart.driving&&(!client.connected||!seated)){cart.network.exited=()=>{};cart.exit({force:true});cart.network.exited=()=>release(id,cart);}
        if(!local)applyNetworkCart(cart,value.state,dt,!seen.has(id));
        else if(!active)cart.step(dt,new Set());
        cart.syncRider();
        seen.set(id,value.seq);
        for(const [role,playerId] of [['driver',value.driverId],['passenger',value.passengerId]]){
          const seat=cart[`${role}Seat`],styling=cart[`${role}Style`];seat.visible=!!playerId;
          if(playerId===me&&cart.driving)continue;
          const member=client.state.players.find(p=>p.id===playerId),key=`${id}:${role}`;
          if(member&&styles.get(key)!==JSON.stringify(member.style)){styles.set(key,JSON.stringify(member.style));styling.apply(member.style);(role==='driver'?cart.fitDriver:cart.fitPassenger)();}
          if(member)styling.update(dt);
        }
        if(value.mode==='push'&&local&&(!active||!keys.has('KeyZ')))release(id,cart);
        if(!value.controllerId&&active&&keys.has('KeyZ')&&cart.eligible&&!pending.has(id)){
          pending.add(id);send('cart-claim',id,{mode:'push'}).catch(e=>onError(e.message)).finally(()=>pending.delete(id));
        }
      }
    },
    destroy(){destroyed=true;off();for(const cart of fleet.carts)cart.network=null;},
  };
}
