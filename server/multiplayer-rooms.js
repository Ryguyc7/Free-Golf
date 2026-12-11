import {roomVoiceSignal} from './proximity-voice-relay.js';
import {createRoomEnvironment,changeRoomEnvironment} from '../src/multiplayer-environment.js';
import {cleanCartState,cartAction,updatePlayerCart,releasePlayerCarts} from './multiplayer-carts.js';

const ballNumbers=['x','y','z','vx','vy','vz','groundHeight','sideSpin','restitution','flightGravityScale','windScale','rollResistanceScale'];
const ballFlags=['moving','onTee','inCup','holed','inWater','terrainGrounded'];
export function cleanNetworkBall(value,ownerId){
  if(!value||value.ownerId&&value.ownerId!==ownerId)throw new Error('You can only update your own ball.');
  const ball={ownerId};
  for(const key of ballNumbers)if(value[key]!==undefined){
    if(!Number.isFinite(value[key])||Math.abs(value[key])>10000)throw new Error('Invalid ball position.');
    ball[key]=value[key];
  }
  if(!['x','y','z'].every(key=>Number.isFinite(ball[key])))throw new Error('Missing ball position.');
  for(const key of ballFlags)ball[key]=value[key]===true;
  if(Number.isInteger(value.cupId))ball.cupId=value.cupId;
  if(typeof value.ballTypeId==='string'&&['standard','firecracker','rubber','moss','anchor','skipper'].includes(value.ballTypeId))ball.ballTypeId=value.ballTypeId;
  return ball;
}
function cleanPose(value){
  if(!value)return null;
  const pose={};for(const key of ['x','y','z','yaw','pitch']){
    if(!Number.isFinite(value[key])||Math.abs(value[key])>10000)throw new Error('Invalid golfer position.');pose[key]=value[key];
  }
  pose.clubId=['driver','iron5','iron7','wedge','putter','hockey'].includes(value.clubId)?value.clubId:'driver';
  if(value.equipmentAvailable!==undefined)pose.equipmentAvailable=value.equipmentAvailable===true;
  if(Array.isArray(value.bagClubs))pose.bagClubs=[...new Set(value.bagClubs)].filter(id=>['driver','iron5','iron7','wedge','putter','hockey'].includes(id));
  if(value.bagVariants&&typeof value.bagVariants==='object')pose.bagVariants=Object.fromEntries(
    ['driver','iron5','iron7','wedge','putter','hockey'].map(id=>[id,typeof value.bagVariants[id]==='string'&&/^[a-z0-9-]{1,32}$/.test(value.bagVariants[id])?value.bagVariants[id]:null]));
  if(Array.isArray(value.clubPosition)&&value.clubPosition.length===3&&value.clubPosition.every(n=>Number.isFinite(n)&&Math.abs(n)<10))pose.clubPosition=value.clubPosition;
  if(Array.isArray(value.clubQuaternion)&&value.clubQuaternion.length===4&&value.clubQuaternion.every(n=>Number.isFinite(n)&&Math.abs(n)<=1.01))pose.clubQuaternion=value.clubQuaternion;
  return pose;
}
const nameOf=value=>String(value??'Golfer').replace(/[\x00-\x1f]/g,'').trim().slice(0,24)||'Golfer';
const randomHex=length=>Array.from(globalThis.crypto.getRandomValues(new Uint8Array(length)),value=>value.toString(16).padStart(2,'0')).join('');
const equalToken=(a,b)=>{if(a.length!==b.length)return false;let difference=0;for(let i=0;i<a.length;i++)difference|=a.charCodeAt(i)^b.charCodeAt(i);return difference===0;};

// The room authority (browser host or Node server) owns turns and stroke counts.
// Clients simulate only
// their own shot; neither another player nor another ball can be targeted.
export class MultiplayerRooms{
  constructor({now=Date.now,createCode=()=>randomHex(3).toUpperCase()}={}){this.rooms=new Map();this.now=now;this.createCode=createCode;}
  create({name,holes=18,style={}}={}){
    let code;do{code=this.createCode();}while(this.rooms.has(code));
    const room={code,hostId:null,holes:holes===9?9:18,holeIndex:0,seed:18072,status:'lobby',phase:'loading',turnId:null,revision:0,resetVersion:0,resetVote:null,resetOutcome:null,players:[],listeners:new Set(),touched:this.now()};
    room.environment=createRoomEnvironment(this.now());room.carts=[];
    this.rooms.set(code,room);return this.addPlayer(room,name,style);
  }
  join({code,name,style={}}){
    const room=this.rooms.get(String(code).trim().toUpperCase());
    if(!room)throw new Error('Room not found. Check the code and game server.');
    if(room.status!=='lobby')throw new Error('This round has started. Join a new lobby.');
    if(room.players.length>=4)throw new Error('This room already has four golfers.');
    return this.addPlayer(room,name,style);
  }
  addPlayer(room,name,style){
    const player={id:randomHex(12),token:randomHex(24),name:nameOf(name),connected:false,ready:false,ball:null,pose:null,style:this.style(style),strokes:0,scores:Array(room.holes).fill(null)};
    room.players.push(player);room.hostId??=player.id;this.publish(room);
    return {code:room.code,playerId:player.id,token:player.token,state:this.snapshot(room)};
  }
  style(style){return style&&typeof style==='object'&&JSON.stringify(style).length<4096?structuredClone(style):{};}
  authenticate({code,playerId,token}={}){
    const room=this.rooms.get(String(code??'').toUpperCase()),player=room?.players.find(value=>value.id===playerId);
    const supplied=String(token??''),expected=player?.token??'';
    if(!room||!player||!equalToken(supplied,expected))throw new Error('Your room session has ended.');
    room.touched=this.now();this.expireResetVote(room);return {room,player};
  }
  snapshot(room){return {code:room.code,hostId:room.hostId,holes:room.holes,holeIndex:room.holeIndex,seed:room.seed,status:room.status,phase:room.phase,turnId:room.turnId,revision:room.revision,resetVersion:room.resetVersion,
    serverNow:this.now(),environment:structuredClone(room.environment),carts:structuredClone(room.carts),
    resetVote:room.resetVote?{id:room.resetVote.id,requestedBy:room.resetVote.requestedBy,voters:[...room.resetVote.voters],yes:[...room.resetVote.yes],expiresAt:room.resetVote.expiresAt}:null,resetOutcome:room.resetOutcome?{...room.resetOutcome}:null,
    players:room.players.map(({id,name,connected,ready,ball,pose,style,strokes,scores})=>structuredClone({id,name,connected,ready,ball,pose,style,strokes,scores}))};}
  publish(room,event=null){
    room.revision++;room.touched=this.now();const message=event?{...event,revision:room.revision}:{type:'state',state:this.snapshot(room)};
    for(const listener of room.listeners)listener(message);
  }
  subscribe(auth,listener){const {room,player}=this.authenticate(auth);player.connections=(player.connections??0)+1;player.connected=true;
    if(!room.players.find(p=>p.id===room.hostId)?.connected)room.hostId=player.id;
    if(room.status==='playing'&&room.phase==='waiting'){room.turnId=player.id;room.phase=player.ready?'aiming':'loading';}
    this.publish(room);room.listeners.add(listener);listener({type:'state',state:this.snapshot(room)});
    return ()=>{room.listeners.delete(listener);player.connections=Math.max(0,player.connections-1);};}
  disconnect(auth){
    let room,player;try{({room,player}=this.authenticate(auth));}catch{return;}
    if(player.connections)return;
    if(room.resetVote)this.finishResetVote(room,'declined');
    player.connected=false;
    releasePlayerCarts(room,player.id);
    if(room.hostId===player.id)room.hostId=room.players.find(value=>value.connected)?.id??player.id;
    if(room.turnId===player.id&&room.status==='playing'){
      if(player.ball){player.ball.moving=false;player.ball.vx=player.ball.vy=player.ball.vz=0;}
      this.advance(room,player.id);
    }
    this.publish(room);
  }
  advance(room,previousId){
    const next=room.players.filter(p=>p.connected&&p.ready&&!p.ball?.holed);
    if(!next.length){
      const connected=room.players.filter(p=>p.connected),loading=connected.find(p=>!p.ready);
      if(!connected.length){room.phase='waiting';room.turnId=null;return;}
      if(loading){room.phase='loading';room.turnId=loading.id;return;}
      room.status='hole-complete';room.phase='finished';room.turnId=null;return;
    }
    const from=room.players.findIndex(p=>p.id===previousId);
    room.turnId=room.players.slice(from+1).concat(room.players.slice(0,from+1)).find(p=>next.includes(p))?.id??next[0].id;room.phase='aiming';
  }
  expireResetVote(room){if(room.resetVote&&this.now()>=room.resetVote.expiresAt)this.finishResetVote(room,'expired');}
  finishResetVote(room,status){
    const vote=room.resetVote;if(!vote)return;
    clearTimeout(vote.timer);room.resetVote=null;
    room.resetOutcome={id:vote.id,requestedBy:vote.requestedBy,status};
    if(status==='approved'){
      room.carts=[];
      room.resetVersion++;room.status='playing';room.phase='loading';room.turnId=room.players.find(p=>p.connected)?.id??null;
      for(const player of room.players){player.ready=false;player.ball=null;player.strokes=0;player.scores[room.holeIndex]=null;}
    }
    this.publish(room);
  }
  act(auth,message){
    const {room,player}=this.authenticate(auth),type=message?.type;
    if(type==='leave'){
      releasePlayerCarts(room,player.id);
      if(room.resetVote)this.finishResetVote(room,'declined');
      room.players=room.players.filter(p=>p!==player);if(room.hostId===player.id)room.hostId=room.players.find(p=>p.connected)?.id??room.players[0]?.id;
      if(room.turnId===player.id)this.advance(room,player.id);
      if(!room.players.length)this.rooms.delete(room.code);else this.publish(room);return null;
    }
    if(type==='reset-request'){
      if(!player.connected||!['playing','hole-complete'].includes(room.status)||!['aiming','finished'].includes(room.phase))throw new Error('Wait for the shot to finish before requesting a reset.');
      if(message.holeIndex!==room.holeIndex)throw new Error('That reset belongs to another hole.');
      if((message.resetVersion??0)!==room.resetVersion)throw new Error('That reset request is out of date.');
      if(room.resetVote)throw new Error('A reset request is already waiting for everyone’s vote.');
      const voters=room.players.filter(p=>p.connected).map(p=>p.id);
      if(voters.length<2)throw new Error('At least two connected golfers must agree to a multiplayer reset.');
      const vote={id:randomHex(12),requestedBy:player.id,voters,yes:[player.id],expiresAt:this.now()+30000};
      vote.timer=setTimeout(()=>{if(room.resetVote===vote)this.finishResetVote(room,'expired');},30000);vote.timer.unref?.();
      room.resetVote=vote;room.resetOutcome=null;this.publish(room);return this.snapshot(room);
    }
    if(type==='reset-vote'){
      const vote=room.resetVote;
      if(!vote||message.voteId!==vote.id||!vote.voters.includes(player.id)||!player.connected)throw new Error('This reset request is no longer active.');
      if(typeof message.agree!=='boolean')throw new Error('Choose Yes or No.');
      if(!message.agree)this.finishResetVote(room,'declined');
      else{
        if(!vote.yes.includes(player.id))vote.yes.push(player.id);
        if(vote.voters.every(id=>vote.yes.includes(id)&&room.players.some(p=>p.id===id&&p.connected)))this.finishResetVote(room,'approved');
        else this.publish(room);
      }
      return this.snapshot(room);
    }
    if(type==='voice'){
      const signal=roomVoiceSignal(room,player.id,message);
      for(const listener of room.listeners)listener(signal);return null;
    }
    if(type==='environment'){
      if(player.id!==room.hostId||!player.connected)throw new Error('Only the host can change the shared weather and world settings.');
      room.environment=changeRoomEnvironment(room.environment,this.now(),message.patch);
      if(!room.environment.cartsEnabled)for(const p of room.players)releasePlayerCarts(room,p.id);
      this.publish(room);return this.snapshot(room);
    }
    if(type==='start'){
      if(player.id!==room.hostId||room.status!=='lobby'||room.players.filter(p=>p.connected).length<2)throw new Error('The host can start once two golfers are connected.');
      room.carts=[];for(const p of room.players){p.ready=false;p.ball=null;}
      room.status='playing';room.phase='loading';room.turnId=room.players.find(p=>p.connected).id;this.publish(room);return this.snapshot(room);
    }
    if(type==='next'){
      if(room.resetVote)throw new Error('Finish the reset vote first.');
      if(player.id!==room.hostId||room.status!=='hole-complete')throw new Error('Wait for everyone to finish the hole.');
      if(room.holeIndex+1>=room.holes){room.status='complete';room.phase='finished';room.turnId=null;}
      else{room.carts=[];room.holeIndex++;room.status='playing';room.phase='loading';room.turnId=room.players.find(p=>p.connected)?.id;for(const p of room.players){p.ball=null;p.ready=false;p.strokes=0;}}
      this.publish(room);return this.snapshot(room);
    }
    if(message.holeIndex!==room.holeIndex)throw new Error('That update belongs to another hole.');
    if((message.resetVersion??0)!==room.resetVersion)throw new Error('That update was sent before the hole was reset.');
    if(type==='carts-init'){
      if(player.id!==room.hostId||!player.connected||!player.ready)throw new Error('Only the host can park the shared carts.');
      if(!room.carts.length){
        if(!Array.isArray(message.carts)||message.carts.length>2)throw new Error('Invalid carts.');
        room.carts=message.carts.map((state,id)=>({id,seq:0,driverId:null,passengerId:null,controllerId:null,mode:null,state:cleanCartState(state)}));
        this.publish(room);
      }return this.snapshot(room);
    }
    if(type==='cart-claim'||type==='cart-release'||type==='cart-water-reset'){
      if(!player.connected)throw new Error('Reconnect to use a cart.');
      cartAction(room,player,message);this.publish(room);return this.snapshot(room);
    }
    if(type==='cart-horn'){
      const cart=room.carts.find(c=>c.id===message.cartId&&c.driverId===player.id);
      if(!cart||!player.connected)throw new Error('Enter the cart first.');
      if(this.now()-(cart.honkAt??-Infinity)<400)return null;cart.honkAt=this.now();
      this.publish(room,{type:'cart-horn',cartId:cart.id,playerId:player.id});return null;
    }
    if(type==='ready'){
      if(!['lobby','playing'].includes(room.status)||player.ready)return this.snapshot(room);
      const initialCarts=player.id===room.hostId&&!room.carts.length&&Array.isArray(message.carts)?message.carts:null;
      if(initialCarts&&initialCarts.length>2)throw new Error('Invalid carts.');
      const parked=initialCarts?.map((state,id)=>({id,seq:0,driverId:null,passengerId:null,controllerId:null,mode:null,state:cleanCartState(state)}));
      player.ball=cleanNetworkBall(message.ball,player.id);player.ball.moving=false;player.ball.onTee=true;player.ball.holed=player.ball.inCup=false;
      player.pose=cleanPose(message.pose);player.style=this.style(message.style);player.ready=true;
      if(parked)room.carts=parked;
      if(room.status==='playing'&&room.players.filter(p=>p.connected).every(p=>p.ready))room.phase='aiming';
      this.publish(room);return this.snapshot(room);
    }
    if(type==='update'){
      const pose=cleanPose(message.pose);let ball;
      if(message.ball){
        if(room.status!=='playing'||room.turnId!==player.id||room.phase!=='rolling')throw new Error('It is not your shot.');
        ball=cleanNetworkBall(message.ball,player.id);
      }
      const style=message.style?this.style(message.style):player.style;
      const cart=message.cart?updatePlayerCart(room,player,message.cart):null;
      player.pose=pose;player.style=style;if(ball)player.ball=ball;
      this.publish(room,{type:'update',playerId:player.id,pose:player.pose,style:player.style,ball:message.ball?player.ball:null,cart});return null;
    }
    if(type==='shot'){
      if(room.resetVote)throw new Error('Wait for the reset vote to finish.');
      if(room.status!=='playing'||room.phase!=='aiming'||room.turnId!==player.id||!player.ready||player.ball?.holed)throw new Error('It is not your turn.');
      player.ball=cleanNetworkBall(message.ball,player.id);player.ball.onTee=false;player.ball.moving=true;
      player.strokes++;room.phase='rolling';this.publish(room);return this.snapshot(room);
    }
    if(type==='settle'||type==='pickup'){
      if(room.resetVote)throw new Error('Wait for the reset vote to finish.');
      if(room.status!=='playing'||room.turnId!==player.id||(type==='settle'?room.phase!=='rolling':room.phase!=='aiming'))throw new Error('It is not your turn.');
      const ball=type==='pickup'?{...player.ball,holed:true,inCup:true}:cleanNetworkBall(message.ball,player.id);
      const count=message.strokes;if(type==='settle'&&Number.isInteger(count))player.strokes=Math.min(99,Math.max(player.strokes,count));
      if(type==='pickup')player.strokes=Math.max(12,player.strokes);
      if(player.strokes>=12)ball.holed=ball.inCup=true;
      ball.moving=false;ball.vx=ball.vy=ball.vz=0;player.ball=ball;
      if(ball.holed||ball.inCup){ball.holed=true;player.scores[room.holeIndex]=player.strokes;}
      this.advance(room,player.id);this.publish(room);return this.snapshot(room);
    }
    throw new Error('Unknown room action.');
  }
  prune(){for(const [code,room] of this.rooms)if(this.now()-room.touched>30*60*1000){clearTimeout(room.resetVote?.timer);this.rooms.delete(code);}}
}
