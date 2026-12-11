import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createMultiplayerApi} from '../server/multiplayer-api.js';

test('authenticated voice signaling reaches only its recipient, including while waiting for a golf turn',{timeout:10000},async t=>{
  const api=createMultiplayerApi(),server=createServer(api.middleware),streams=[];
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base=`http://127.0.0.1:${server.address().port}/api/multiplayer/`;
  t.after(async()=>{for(const stream of streams)stream.abort();api.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));});
  async function post(action,body){const response=await fetch(base+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});return {status:response.status,value:await response.json()};}
  const created=(await post('create',{name:'Alex'})).value,joined=(await post('join',{code:created.code,name:'Bea'})).value;
  const auth=member=>({code:member.code,playerId:member.playerId,token:member.token});
  async function listen(member){
    const controller=new AbortController(),events=[],waiting=[];streams.push(controller);
    const response=await fetch(base+'events?'+new URLSearchParams(auth(member)),{signal:controller.signal});assert.equal(response.status,200);
    const reader=response.body.getReader(),decoder=new TextDecoder();let buffer='';
    const pump=(async()=>{try{for(;;){const chunk=await reader.read();if(chunk.done)break;buffer+=decoder.decode(chunk.value,{stream:true});
      let index;while((index=buffer.indexOf('\n\n'))>=0){const line=buffer.slice(0,index);buffer=buffer.slice(index+2);if(!line.startsWith('data: '))continue;
        const event=JSON.parse(line.slice(6));events.push(event);for(const waiter of [...waiting])if(waiter.type===event.type){waiting.splice(waiting.indexOf(waiter),1);clearTimeout(waiter.timer);waiter.resolve(event);}
      }
    }}catch(error){if(!controller.signal.aborted)throw error;}})();
    t.after(()=>pump.catch(()=>{}));
    return {events,wait(type){const found=events.find(event=>event.type===type);if(found)return Promise.resolve(found);return new Promise((resolve,reject)=>{
      const waiter={type,resolve,timer:setTimeout(()=>reject(new Error(`Missing ${type} event`)),2000)};waiting.push(waiter);
    });}};
  }
  const a=await listen(created),b=await listen(joined);await a.wait('state');await b.wait('state');
  const sent=await post('action',{auth:auth(joined),message:{type:'voice',to:created.playerId,from:'spoofed',talking:true}});
  assert.equal(sent.status,200);const received=await a.wait('voice');
  assert.equal(received.from,joined.playerId);assert.equal(received.to,created.playerId);assert.equal(received.talking,true);
  assert.equal(b.events.some(event=>event.type==='voice'),false,'voice SDP is not echoed to other room members');
  const elsewhere=(await post('create',{name:'Other room'})).value;
  const crossRoom=await post('action',{auth:auth(joined),message:{type:'voice',to:elsewhere.playerId,talking:true}});assert.equal(crossRoom.status,400);
  const forged=await post('action',{auth:{...auth(joined),token:'wrong'},message:{type:'voice',to:created.playerId,talking:true}});assert.equal(forged.status,400);
  assert.equal(api.rooms.rooms.get(created.code).status,'lobby','voice does not start or advance the round');
});
