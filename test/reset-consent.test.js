import test from 'node:test';
import assert from 'node:assert/strict';
import {MultiplayerRooms} from '../server/multiplayer-rooms.js';
import {ResetConsent,createResetConfirmation} from '../src/reset-confirmation.js';
import {MultiplayerClient} from '../src/multiplayer-client.js';

const ball=id=>({ownerId:id,x:10,y:1,z:2,moving:false,onTee:true});
function setup(count=2){
  let time=1000;const rooms=new MultiplayerRooms({now:()=>time});
  const auths=[rooms.create({name:'Alex'})];
  for(let i=1;i<count;i++)auths.push(rooms.join({code:auths[0].code,name:`Golfer ${i+1}`}));
  const clients=auths.map(auth=>{
    const client={auth,connected:true,state:auth.state,listeners:new Set(),get playing(){return this.state?.status!=='lobby';},
      listen(fn){this.listeners.add(fn);fn({type:'state'});return ()=>this.listeners.delete(fn);},
      async send(message){const state=rooms.act(auth,{resetVersion:this.state.resetVersion,...message});if(state)this.state=state;return {state};}};
    client.stop=rooms.subscribe(auth,event=>{if(event.type==='state'){client.state=event.state;for(const fn of client.listeners)fn(event);}});
    return client;
  });
  rooms.act(auths[0],{type:'start'});
  for(const auth of auths)rooms.act(auth,{type:'ready',holeIndex:0,ball:ball(auth.playerId)});
  return {rooms,auths,clients,advanceTime:amount=>{time+=amount;},room:rooms.rooms.get(auths[0].code)};
}
const flush=()=>new Promise(resolve=>setImmediate(resolve));

test('solo R confirmation does nothing until Yes, and No never resets the hole',async()=>{
  let resets=0,opened=0,closed=0;
  const consent=new ResetConsent({onReset:()=>resets++,onOpen:()=>opened++,onClose:()=>closed++});
  consent.request();assert.equal(resets,0);assert.equal(consent.active,true);
  await consent.respond(false);assert.equal(resets,0);assert.equal(consent.active,false);
  consent.request();await consent.respond(true);assert.equal(resets,1);assert.equal(opened,2);assert.equal(closed,2);consent.destroy();
});

test('the popup focuses No, and closing it cancels rather than resetting',async()=>{
  const previous=globalThis.document,nodes=new Map();let dialog,resets=0;
  const node=()=>({textContent:'',disabled:false,focus(){this.focused=true;}});
  for(const selector of ['#reset-confirmation-message','.reset-vote-status','.reset-error','[data-yes]','[data-no]'])nodes.set(selector,node());
  globalThis.document={body:{append(value){dialog=value;}},createElement:()=>({open:false,events:{},setAttribute(){},querySelector:selector=>nodes.get(selector),
    addEventListener(name,fn){this.events[name]=fn;},showModal(){this.open=true;},close(){this.open=false;},remove(){this.removed=true;}})};
  let popup;
  try{
    popup=createResetConfirmation({onReset:()=>resets++});popup.open();
    assert.equal(dialog.open,true);assert.equal(nodes.get('[data-no]').focused,true);assert.equal(resets,0);
    let prevented=false;dialog.events.cancel({preventDefault(){prevented=true;}});
    assert.equal(prevented,true);assert.equal(dialog.open,false);assert.equal(resets,0);
    popup.open();await nodes.get('[data-yes]').onclick();assert.equal(resets,1);assert.equal(dialog.open,false);
  }finally{popup?.destroy();globalThis.document=previous;}
});

test('a two-player reset requires both Yes votes and resets both clients exactly once',async()=>{
  const {rooms,auths,clients,room}=setup(),resets=[0,0];
  const models=clients.map((client,i)=>new ResetConsent({client,onReset:()=>resets[i]++}));
  room.players[0].strokes=3;room.players[1].strokes=2;
  room.holeIndex=1;room.players.forEach(p=>{p.scores[0]=4;p.scores[1]=3;});rooms.publish(room);
  models[0].request();assert.equal(room.resetVote,null);
  await models[0].respond(true);assert.ok(room.resetVote);assert.equal(room.resetVersion,0);assert.deepEqual(resets,[0,0]);
  assert.equal(models[1].active,true);assert.equal(room.players[0].strokes,3);
  rooms.act(auths[0],{type:'reset-vote',voteId:room.resetVote.id,agree:true});assert.equal(room.resetVersion,0,'repeating your own Yes is not another vote');
  await models[1].respond(true);await flush();
  assert.equal(room.resetVersion,1);assert.deepEqual(resets,[1,1]);assert.equal(room.phase,'loading');assert.equal(room.holeIndex,1);
  for(const player of room.players){assert.equal(player.ball,null);assert.equal(player.ready,false);assert.equal(player.strokes,0);assert.deepEqual(player.scores.slice(0,2),[4,null]);}
  clients.forEach(c=>c.listeners.forEach(fn=>fn({type:'state'})));await flush();assert.deepEqual(resets,[1,1]);models.forEach(m=>m.destroy());
});

test('No cancels a multiplayer reset for everyone without changing ball, turn or strokes',async()=>{
  const {clients,room}=setup();let resets=0;
  const models=clients.map(client=>new ResetConsent({client,onReset:()=>resets++}));
  room.players[0].strokes=2;const before=structuredClone(room.players.map(p=>({ball:p.ball,strokes:p.strokes}))),turn=room.turnId;
  models[0].request();await models[0].respond(true);await models[1].respond(false);await flush();
  assert.equal(resets,0);assert.equal(room.resetVersion,0);assert.equal(room.resetVote,null);assert.equal(room.resetOutcome.status,'declined');
  assert.equal(room.turnId,turn);assert.deepEqual(room.players.map(p=>({ball:p.ball,strokes:p.strokes})),before);
  assert.ok(models.every(m=>!m.active));models.forEach(m=>m.destroy());
});

test('all golfers must agree; timeout, leaving or disconnecting cannot shrink the quorum into approval',()=>{
  for(const ending of ['timeout','leave','disconnect']){
    const {rooms,auths,clients,room,advanceTime}=setup(3);
    rooms.act(auths[0],{type:'reset-request',holeIndex:0});
    rooms.act(auths[1],{type:'reset-vote',voteId:room.resetVote.id,agree:true});assert.equal(room.resetVersion,0);
    if(ending==='timeout'){advanceTime(30001);rooms.expireResetVote(room);}
    if(ending==='leave')rooms.act(auths[2],{type:'leave'});
    if(ending==='disconnect'){clients[2].stop();rooms.disconnect(auths[2]);}
    assert.equal(room.resetVote,null);assert.equal(room.resetVersion,0);assert.notEqual(room.resetOutcome.status,'approved');
  }
});

test('reset voting rejects stale or forged votes and blocks strokes until the vote finishes',()=>{
  const {rooms,auths,room}=setup();rooms.act(auths[0],{type:'reset-request',holeIndex:0});const id=room.resetVote.id;
  assert.throws(()=>rooms.act({...auths[1],playerId:auths[0].playerId},{type:'reset-vote',voteId:id,agree:true}),/session/);
  assert.throws(()=>rooms.act(auths[1],{type:'reset-vote',voteId:'old',agree:true}),/no longer active/);
  assert.throws(()=>rooms.act(auths[0],{type:'shot',holeIndex:0,ball:ball(auths[0].playerId)}),/vote/);
  rooms.act(auths[1],{type:'reset-vote',voteId:id,agree:true});
  assert.throws(()=>rooms.act(auths[1],{type:'ready',holeIndex:0,ball:ball(auths[1].playerId),resetVersion:0}),/before/);
  assert.throws(()=>rooms.act(auths[1],{type:'reset-vote',voteId:id,agree:true}),/no longer active/);
  rooms.act(auths[0],{type:'ready',holeIndex:0,resetVersion:1,ball:ball(auths[0].playerId)});assert.equal(room.players[0].ready,true);
});

test('queued network updates keep the reset version they were created with',async()=>{
  const sent=[];let release;const blocked=new Promise(resolve=>{release=resolve;});
  const client=new MultiplayerClient({storage:null,fetcher:async(url,request)=>{sent.push(JSON.parse(request.body).message);return {ok:true,json:async()=>({})};}});
  client.auth={code:'ROOM',playerId:'one',token:'secret'};client.state={resetVersion:0};client.queue=blocked;
  const pending=client.send({type:'update',holeIndex:0});client.state.resetVersion=1;release();await pending;
  assert.equal(sent[0].resetVersion,0,'a queued pre-reset shot cannot become a post-reset update');
});
