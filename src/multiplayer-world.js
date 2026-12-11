import * as THREE from 'three';
import {createPlayerAvatar} from './player-avatar.js';
import {createGolfCartBagStowage} from './golf-cart-bag.js';
import {applyClubVariantAppearance,clubVariant} from './club-variants.js';

export function networkBallState(ball){
  const state={};for(const key of ['ownerId','x','y','z','vx','vy','vz','groundHeight','sideSpin','restitution','flightGravityScale','windScale','rollResistanceScale','moving','onTee','inCup','holed','inWater','terrainGrounded','cupId','ballTypeId','clubVariant','shotShape'])if(ball[key]!==undefined)state[key]=ball[key];return state;
}

export function canStrikeRoomBall(room,playerId,ball,connected=true){
  return !!connected&&room?.status==='playing'&&room.phase==='aiming'&&room.turnId===playerId&&ball?.ownerId===playerId&&!ball.inCup&&!ball.holed;
}
export function roomWorldUrl(href,room){
  if(room.status==='lobby'){const url=new URL(href);url.searchParams.set('map','island');url.searchParams.set('mp',room.code);for(const key of ['hole','holes','nine','admin','join'])url.searchParams.delete(key);return url.href;}
  const url=new URL(href);url.searchParams.set('map','course18');url.searchParams.set('hole',String(room.holeIndex+1));url.searchParams.set('mp',room.code);
  url.searchParams.delete('admin');url.searchParams.delete('nine');url.searchParams.delete('join');if(room.holes===9)url.searchParams.set('holes','9');else url.searchParams.delete('holes');return url.href;
}
export function createMultiplayerWorld({client,scene,camera,player,avatar,clubRigs,course,carts,getBall,setBall,getShot,setShot,getClub,getClubPose,canSettle,onTurn,onNavigate,onError}){
  const me=client.auth?.playerId,roomCode=client.state?.code,shared=!!client.state,inMatch=client.playing&&course.round,peers=new Map();
  const initialBall={...networkBallState(getBall()),ownerId:me};let activated=false,navigating=false,lastTurn=null,shotPending=false,finishPending=false,rolling=false,sendElapsed=0,settled=0,timer;
  const current=()=>client.state;
  const pose=()=>({x:player.position.x,y:player.position.y,z:player.position.z,yaw:player.rotation.y,pitch:camera.rotation.x,clubId:getClub(),
    equipmentAvailable:avatar.equipmentAvailable,bagClubs:avatar.bag.inventory,
    bagVariants:Object.fromEntries([...avatar.bag.clubs].map(([id,copy])=>[id,copy.userData.clubVariant??null])),...getClubPose()});
  function addPeer(member){
    const root=new THREE.Group();root.name=`Multiplayer golfer: ${member.name}`;scene.add(root);
    const inventory=new Set(member.pose?.bagClubs??['driver','wedge','putter']);
    const body=createPlayerAvatar(root,{isLocal:false,clubRigs,clubUnlocks:inventory,storage:null});body.styling.apply(member.style);
    const held=new THREE.Group();held.name='Remote held clubs';root.add(held);const copies=new Map();
    for(const [id,rig] of Object.entries(clubRigs)){const copy=rig.root.clone(true);held.add(copy);copies.set(id,copy);copy.visible=false;}
    const tee=course.holes[0].tee??{x:0,z:0};root.position.set(tee.x+1+peers.size*.8,course.terrain.height(tee.x,tee.z),tee.z+1.5);
    const label=document.createElement('span');label.className='multiplayer-golfer-name';label.textContent=member.name;document.getElementById('hud').append(label);
    peers.set(member.id,{root,body,inventory,copies,label,target:new THREE.Vector3(),style:JSON.stringify(member.style)});
  }
  if(shared)for(const member of current().players.filter(p=>p.id!==me))addPeer(member);
  function sync(){
    if(!activated)return;const room=current();
    if(!room)return;
    if(!shared||room.code!==roomCode||(room.status==='lobby'?!!course.round:!inMatch||room.holeIndex!==course.holeIndex)){if(!navigating){navigating=true;onNavigate(roomWorldUrl(location.href,room));}return;}
    for(const member of room.players)if(member.id!==me&&!peers.has(member.id))addPeer(member);
    if(!inMatch)return;
    const up=room.players.find(p=>p.id===room.turnId),key=`${room.holeIndex}:${room.turnId}`;
    if(key!==lastTurn){
      lastTurn=key;shotPending=finishPending=false;settled=0;rolling=room.phase==='rolling'&&room.turnId===me;
      if(up?.ball){setBall({...up.ball});setShot(up.strokes);}onTurn?.(up);
    }else if(up?.ball&&getBall().ownerId!==up.id){setBall({...up.ball});setShot(up.strokes);
    }else if(up?.id!==me&&up?.ball){
      const ball=getBall();for(const key of ['moving','onTee','inCup','holed','inWater','terrainGrounded','vx','vy','vz','groundHeight'])ball[key]=up.ball[key];
    }
  }
  const unsubscribe=client.listen(event=>{if(event.type==='state'||event.type==='connection')sync();if(event.type==='error')onError?.(event.message);});
  const world={peers,get enabled(){return inMatch&&!!current()&&current().status!=='lobby';},
    get canHit(){return !world.enabled||!shotPending&&canStrikeRoomBall(current(),me,getBall(),client.connected);},
    get simulateBall(){return !world.enabled||client.connected&&current().turnId===me&&current().status==='playing'&&current().phase!=='loading';},
    get ownShotRolling(){return world.enabled&&rolling;},
    get ballVisible(){const up=current()?.players.find(p=>p.id===current().turnId);return !world.enabled||!!up?.ready&&!!up.ball&&!up.ball.holed;},
    activate(){activated=true;timer=setTimeout(async()=>{
      sync();if(!shared||navigating)return;
      const own=client.me;
      if(own.ready&&own.pose){player.position.set(own.pose.x,own.pose.y,own.pose.z);player.rotation.y=own.pose.yaw;}
      if(!own.ready){const slot=current().players.findIndex(p=>p.id===me);if(slot>0){player.position.x+=slot*.8;player.position.z+=.65;player.position.y=course.terrain.height(player.position.x,player.position.z);}}
      if(own.ready&&current().turnId===me&&own.ball){setBall({...own.ball});setShot(own.strokes);rolling=current().phase==='rolling';}
      if(!own.ready)try{await client.send({type:'ready',holeIndex:course.holeIndex??0,ball:initialBall,pose:pose(),style:avatar.styling.style,carts:carts?.initial()});}catch(error){onError?.(error.message);}
      sync();
    },0);},
    shot(){
      if(!world.enabled)return;shotPending=true;rolling=true;finishPending=false;settled=0;
      client.send({type:'shot',holeIndex:course.holeIndex,ball:networkBallState(getBall())}).then(()=>{shotPending=false;}).catch(error=>{rolling=false;shotPending=false;if(client.me?.ball){setBall({...client.me.ball});setShot(client.me.strokes);}onError?.(error.message);sync();});
    },
    update(dt){
      if(!shared||!current()||!activated||navigating)return;
      const room=current(),up=room.players.find(p=>p.id===room.turnId),ball=getBall();
      if(inMatch&&up&&up.id!==me&&up.ball){
        const blend=1-Math.exp(-24*dt);ball.x+=(up.ball.x-ball.x)*blend;ball.y+=(up.ball.y-ball.y)*blend;ball.z+=(up.ball.z-ball.z)*blend;
        for(const key of ['moving','onTee','inCup','holed','inWater','terrainGrounded','vx','vy','vz','groundHeight'])ball[key]=up.ball[key];
        setShot(up.strokes);
      }
      for(const [id,peer] of peers)if(!room.players.some(member=>member.id===id)){
        peer.stowage?.restore();peer.stowage?.holder.removeFromParent();peer.stowage=null;peer.root.visible=false;peer.label.hidden=true;
      }
      for(const member of room.players){const peer=peers.get(member.id);if(!peer)continue;
        peer.root.visible=member.connected&&member.ready;peer.label.hidden=!peer.root.visible;
        const p=member.pose;if(!p)continue;
        peer.target.set(p.x,p.y,p.z);peer.root.position.lerp(peer.target,1-Math.exp(-12*dt));
        peer.root.rotation.y+=Math.atan2(Math.sin(p.yaw-peer.root.rotation.y),Math.cos(p.yaw-peer.root.rotation.y))*(1-Math.exp(-14*dt));
        if(peer.style!==JSON.stringify(member.style)){peer.style=JSON.stringify(member.style);peer.body.styling.apply(member.style);}
        const seat=member.connected&&member.ready?carts?.seatFor(member.id):null,seated=!!seat;
        if(peer.seatCart!==seat?.cart||peer.seatPassenger!==seat?.passenger){
          peer.stowage?.restore();peer.stowage?.holder.removeFromParent();peer.stowage=null;
          peer.seatCart=seat?.cart;peer.seatPassenger=seat?.passenger;
          if(seat)peer.stowage=createGolfCartBagStowage(peer.body.bag,seat.cart.model.chassis,{passenger:seat.passenger});
        }
        if(p.bagClubs){peer.inventory.clear();for(const id of p.bagClubs)peer.inventory.add(id);}
        const variants=JSON.stringify(p.bagVariants??{});
        if(peer.variants!==variants){peer.variants=variants;for(const [id,copy] of peer.body.bag.clubs)applyClubVariantAppearance({root:copy},clubVariant(id,p.bagVariants?.[id]));}
        peer.body.setEquipmentAvailable(p.equipmentAvailable!==false);
        if(seated&&peer.body.equipmentAvailable)peer.stowage.stow();else peer.stowage?.restore();
        peer.body.update({camera,rig:clubRigs[p.clubId]??clubRigs.driver,clubId:p.clubId,clubVisible:false,showWorldClub:false,dt,moving:!seated});
        peer.body.body.visible=!seated;peer.body.bag.root.visible=member.connected&&member.ready&&peer.body.equipmentAvailable;
        for(const copy of peer.copies.values())copy.parent.visible=!seated&&peer.body.equipmentAvailable;
        for(const [id,copy] of peer.copies){copy.visible=id===p.clubId;if(copy.visible&&p.clubPosition&&p.clubQuaternion){copy.position.fromArray(p.clubPosition);copy.quaternion.fromArray(p.clubQuaternion);}}
        peer.target.copy(peer.root.position);peer.target.y+=1.6;peer.target.project(camera);
        peer.label.hidden=!peer.root.visible||peer.target.z>1||peer.target.z< -1;
        peer.label.style.left=`${(peer.target.x*.5+.5)*innerWidth}px`;peer.label.style.top=`${(-peer.target.y*.5+.5)*innerHeight}px`;
        peer.label.classList.toggle('up-now',member.id===room.turnId);
      }
      if(rolling&&room.turnId===me&&!shotPending&&!finishPending&&room.phase==='rolling'){
        if(!ball.moving&&(!ball.inCup||ball.holed)&&canSettle())settled+=dt;else settled=0;
        if(settled>.18){finishPending=true;client.send({type:'settle',holeIndex:course.holeIndex,ball:networkBallState(ball),strokes:getShot()}).then(()=>{rolling=false;finishPending=false;}).catch(error=>{finishPending=false;onError?.(error.message);});}
      }
      sendElapsed+=dt;if(sendElapsed>.09&&client.me?.ready&&client.connected){sendElapsed=0;
        const cart=carts?.localUpdate();
        client.update({type:'update',holeIndex:course.holeIndex??0,pose:pose(),style:avatar.styling.style,...(cart?{cart}:{}),...(rolling&&!shotPending&&!finishPending&&room.turnId===me&&room.phase==='rolling'?{ball:networkBallState(ball)}: {})});}
    },
    destroy(){clearTimeout(timer);unsubscribe();for(const peer of peers.values()){peer.stowage?.restore();peer.stowage?.holder.removeFromParent();peer.root.removeFromParent();peer.label.remove();}},
  };return world;
}
