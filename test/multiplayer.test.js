import test from 'node:test';
import assert from 'node:assert/strict';
import {MultiplayerRooms} from '../server/multiplayer-rooms.js';
import {MultiplayerClient} from '../src/multiplayer-client.js';
import {canStrikeRoomBall,roomWorldUrl,networkBallState} from '../src/multiplayer-world.js';

const ball=(ownerId,extra={})=>({ownerId,x:0,y:.16,z:-1.25,groundHeight:0,onTee:true,moving:false,vx:0,vy:0,vz:0,...extra});
const pose={x:0,y:0,z:0,yaw:0,pitch:-.5,clubId:'driver'};
function game(count=2){
  const rooms=new MultiplayerRooms(),host=rooms.create({name:'Host',holes:9}),players=[host],off=[];
  for(let i=1;i<count;i++)players.push(rooms.join({code:host.code,name:`Golfer ${i+1}`}));
  for(const auth of players)off.push(rooms.subscribe(auth,()=>{}));
  const act=(auth,type,extra={})=>rooms.act(auth,{type,holeIndex:rooms.authenticate(auth).room.holeIndex,...extra});
  const state=()=>rooms.snapshot(rooms.authenticate(host).room);
  return {rooms,host,players,off,act,state,start(){act(host,'start');for(const auth of players)act(auth,'ready',{ball:ball(auth.playerId),pose});}};
}

test('a room has private sessions, a host-controlled lobby and a shared course',()=>{
  const g=game();assert.equal(g.state().players.length,2);assert.equal(g.state().seed,18072);
  assert.ok(!JSON.stringify(g.state()).includes(g.host.token));
  assert.throws(()=>g.act(g.players[1],'start'),/host/);
  assert.throws(()=>g.rooms.authenticate({...g.host,token:g.players[1].token}),/session/);
  g.start();assert.equal(g.state().phase,'aiming');assert.equal(g.state().turnId,g.host.playerId);
  assert.throws(()=>g.rooms.join({code:g.host.code,name:'Late'}),/started/);
});

test('only the active owner can strike or move a ball, including forged opponent updates',()=>{
  const g=game(3);g.start();const [a,b]=g.players,before=g.state();
  assert.equal(canStrikeRoomBall(before,a.playerId,before.players[0].ball),true);
  assert.equal(canStrikeRoomBall(before,b.playerId,before.players[0].ball),false);
  assert.equal(canStrikeRoomBall(before,a.playerId,before.players[1].ball),false);
  assert.throws(()=>g.act(b,'shot',{ball:ball(b.playerId)}),/turn/);
  assert.throws(()=>g.act(a,'shot',{ball:ball(b.playerId)}),/own ball/);
  g.act(a,'shot',{ball:ball(a.playerId,{vx:-12,vy:4,moving:true,ballTypeId:'firecracker'})});
  assert.equal(g.state().players[0].strokes,1);assert.equal(g.state().phase,'rolling');
  assert.equal(g.state().players[0].ball.ballTypeId,'firecracker');
  assert.throws(()=>g.act(a,'shot',{ball:ball(a.playerId)}),/turn/);
  assert.throws(()=>g.act(b,'update',{pose,ball:ball(b.playerId,{x:50})}),/shot/);
  assert.throws(()=>g.act(a,'update',{pose,ball:ball(b.playerId,{x:50})}),/own ball/);
  assert.deepEqual(g.state().players[1].ball,before.players[1].ball);
  g.act(a,'settle',{ball:ball(a.playerId,{x:-25,onTee:false}),strokes:1});
  const state=g.state();assert.equal(state.turnId,b.playerId);
  assert.equal(state.players[0].ball.onTee,false);assert.equal(state.players[1].ball.onTee,true);
  const visible=state.players.find(p=>p.id===state.turnId).ball;
  assert.equal(visible.ownerId,b.playerId);assert.equal(canStrikeRoomBall(state,a.playerId,visible),false);
});

test('finished golfers are skipped, scores persist and only the host advances the entire room',()=>{
  const g=game();g.start();const [a,b]=g.players;
  for(let hole=0;hole<9;hole++){
    assert.equal(g.state().holeIndex,hole);
    if(hole)for(const auth of g.players)g.act(auth,'ready',{ball:ball(auth.playerId),pose});
    g.act(a,'pickup');assert.equal(g.state().turnId,b.playerId);
    g.act(b,'pickup');assert.equal(g.state().status,'hole-complete');
    assert.throws(()=>g.act(b,'next'),/everyone/);
    g.act(a,'next');
    if(hole<8){assert.equal(g.state().phase,'loading');assert.ok(g.state().players.every(p=>p.ball===null&&!p.ready));
      assert.throws(()=>g.rooms.act(a,{type:'update',holeIndex:hole,pose}),/another hole/);}
  }
  const state=g.state();assert.equal(state.status,'complete');assert.equal(state.turnId,null);
  assert.ok(state.players.every(p=>p.scores.length===9&&p.scores.every(score=>score===12)));
});

test('a disconnected golfer cannot freeze turns and invalid ball coordinates cannot corrupt the room',()=>{
  const g=game();g.start();const [a,b]=g.players;
  assert.throws(()=>g.act(a,'shot',{ball:ball(a.playerId,{x:NaN})}),/Invalid/);
  assert.equal(g.state().phase,'aiming');assert.equal(g.state().players[0].strokes,0);
  g.off[0]();g.rooms.disconnect(a);assert.equal(g.state().turnId,b.playerId);assert.equal(g.state().hostId,b.playerId);
});

test('world links preserve the shared hole and clear admin overrides',()=>{
  const url=new URL(roomWorldUrl('http://localhost:5173/?map=island&admin=1&hole=18&nine=back',{code:'ABCDEF',holes:9,holeIndex:2}));
  assert.equal(url.searchParams.get('map'),'course18');assert.equal(url.searchParams.get('hole'),'3');assert.equal(url.searchParams.get('mp'),'ABCDEF');assert.equal(url.searchParams.get('holes'),'9');assert.equal(url.searchParams.has('admin'),false);assert.equal(url.searchParams.has('nine'),false);
});

test('disconnects during loading or an entire-party reconnect do not skip an unfinished hole',()=>{
  const loading=game();loading.act(loading.host,'start');loading.off[0]();loading.rooms.disconnect(loading.host);
  assert.equal(loading.state().status,'playing');assert.equal(loading.state().phase,'loading');
  loading.act(loading.players[1],'ready',{ball:ball(loading.players[1].playerId),pose});assert.equal(loading.state().phase,'aiming');
  const g=game();g.start();g.off[0]();g.rooms.disconnect(g.players[0]);g.off[1]();g.rooms.disconnect(g.players[1]);
  assert.equal(g.state().phase,'waiting');assert.equal(g.state().status,'playing');
  g.rooms.subscribe(g.host,()=>{});assert.equal(g.state().phase,'aiming');assert.equal(g.state().turnId,g.host.playerId);assert.equal(g.state().holeIndex,0);
});

test('network ball snapshots cannot serialize terrain references or functions into room messages',()=>{
  const live=ball('me',{rockSupport:{sample(){},geometry:new Uint8Array(100000)},terrain:{height(){}}});live.circular=live;
  const state=networkBallState(live);assert.equal(state.ownerId,'me');assert.equal(state.x,0);
  assert.ok(!('rockSupport' in state));assert.ok(!('terrain' in state));assert.ok(JSON.stringify(state).length<500);
});

test('client messages snapshot shots before queued network requests and reconnect with the same identity',async()=>{
  const saved=new Map(),storage={getItem:key=>saved.get(key),setItem:(key,value)=>saved.set(key,value),removeItem:key=>saved.delete(key)};
  const calls=[],streams=[],g=game(),auth=g.host;
  class Events{constructor(url){this.url=url;streams.push(this);}close(){this.closed=true;}}
  const fetcher=async(url,options)=>{const body=JSON.parse(options.body);calls.push({url,body});return {ok:true,json:async()=>url.endsWith('create')?auth:{state:g.state()}};};
  const client=new MultiplayerClient({storage,fetcher,Events});await client.enter('create',{name:'Host'});streams[0].onopen();
  const value=ball(auth.playerId),pending=client.send({type:'shot',ball:value});value.x=999;await pending;
  assert.equal(calls.at(-1).body.message.ball.x,0);
  const restored=new MultiplayerClient({storage,fetcher,Events});await restored.restore();assert.equal(restored.auth.playerId,auth.playerId);assert.equal(streams.length,2);
  let voice=0;restored.listen(event=>{if(event.type==='voice')voice++;});
  streams[1].onmessage({data:JSON.stringify({type:'voice',to:'somebody else',from:'peer',talking:true})});assert.equal(voice,0);
  streams[1].onmessage({data:JSON.stringify({type:'voice',to:auth.playerId,from:'peer',talking:true})});assert.equal(voice,1);
  await restored.leave();assert.equal(restored.auth,null);assert.equal(saved.size,0);assert.equal(streams[1].closed,true);
  streams[1].onmessage({data:JSON.stringify({type:'voice',to:auth.playerId,from:'peer',talking:true})});assert.equal(voice,1,'queued events cannot revive a departed room');
});

test('browser fetch retains its Window receiver when used by the multiplayer client',async()=>{
  const original=globalThis.fetch;
  try{
    globalThis.fetch=async function(){assert.equal(this,globalThis,'unbound browser fetch throws Illegal invocation');return {ok:true,json:async()=>({ok:true})};};
    const client=new MultiplayerClient({storage:null});assert.deepEqual(await client.request('state',{}),{ok:true});
  }finally{globalThis.fetch=original;}
});

test('leaving an unreachable server always clears local room state and closes its stream',async()=>{
  const client=new MultiplayerClient({storage:{removeItem(){}},fetcher:async()=>{throw new Error('Offline');}});
  let closed=false;client.auth={code:'ABC123',playerId:'me',token:'secret'};client.state={code:'ABC123'};client.stream={close(){closed=true;}};
  await client.leave();assert.equal(client.auth,null);assert.equal(client.state,null);assert.equal(closed,true);
});
