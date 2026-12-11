import {BrowserRoomTransport} from './browser-room-transport.js';
const KEY='free-golf-multiplayer-v1';
export class MultiplayerClient{
  constructor({storage=globalThis.sessionStorage,fetcher=globalThis.fetch?.bind(globalThis),Events=globalThis.EventSource,transport=null}={}){
    Object.assign(this,{storage,fetcher,Events,transport});this.auth=null;this.state=null;this.connected=false;this.listeners=new Set();this.queue=Promise.resolve();this.busy=false;
  }
  async request(action,body){
    const started=Date.now();
    if(this.transport){const data=await this.transport.request(action,body);if(Number.isFinite(data?.state?.serverNow))this.clockOffset=data.state.serverNow-(started+Date.now())/2;return data;}
    const response=await this.fetcher(`/api/multiplayer/${action}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
    let data;try{data=await response.json();}catch{throw new Error('Multiplayer is unavailable on this game server.');}
    if(!response.ok)throw new Error(data.error??'The room request failed.');
    if(Number.isFinite(data.state?.serverNow))this.clockOffset=data.state.serverNow-(started+Date.now())/2;
    return data;
  }
  notify(event={type:'state'}){for(const listener of this.listeners)listener(event);}
  accept(state){if(!state||state.code!==this.auth?.code||this.state&&state.revision<this.state.revision)return;
    if(this.clockOffset===undefined&&Number.isFinite(state.serverNow))this.clockOffset=state.serverNow-Date.now();
    this.state=state;this.notify();}
  serverTime(){return Date.now()+(this.clockOffset??0);}
  listen(listener){this.listeners.add(listener);listener({type:'state'});return ()=>this.listeners.delete(listener);}
  events(){
    this.stream?.close();const stream=this.transport?this.transport.events(this.auth):new this.Events(`/api/multiplayer/events?${new URLSearchParams(this.auth)}`);this.stream=stream;
    stream.onopen=()=>{if(this.stream!==stream)return;this.connected=true;this.notify({type:'connection'});};
    stream.onerror=()=>{if(this.stream!==stream)return;this.connected=false;this.notify({type:'connection'});};
    stream.onmessage=event=>{
      if(this.stream!==stream)return;
      const message=JSON.parse(event.data);
      if(message.type==='host-ended'){
        this.ended=true;this.connected=false;if(this.state)for(const player of this.state.players)player.connected=false;
        this.notify({type:'connection'});this.notify({type:'error',message:'The host closed the room. Leave this room to host or join another.'});return;
      }
      if(message.type==='voice'){if(message.to===this.auth?.playerId)this.notify(message);}
      else if(message.type==='state')this.accept(message.state);
      else if(this.state){
        if(Number.isFinite(message.revision)){if(message.revision<this.state.revision)return;this.state.revision=message.revision;}
        if(message.cart){const index=this.state.carts?.findIndex(c=>c.id===message.cart.id);if(index>=0&&message.cart.seq>=this.state.carts[index].seq)this.state.carts[index]=message.cart;}
        const player=this.state.players.find(p=>p.id===message.playerId);
        if(player&&message.type==='update'){player.pose=message.pose;if(message.style)player.style=message.style;if(message.ball)player.ball=message.ball;}
        this.notify(message);
      }
    };
  }
  async restore(){
    if(this.restored)return;this.restored=true;
    try{this.auth=JSON.parse(this.storage?.getItem(KEY)??'null');if(this.auth){const value=await this.request('state',{auth:this.auth});this.accept(value.state);this.events();}}
    catch{this.auth=null;this.state=null;this.storage?.removeItem(KEY);}
  }
  async enter(action,options){
    if(this.auth)await this.leave();const value=await this.request(action,options);
    this.ended=false;this.auth={code:value.code,playerId:value.playerId,token:value.token,...(value.transport?{transport:value.transport,hosting:!!value.hosting}:{})};this.storage?.setItem(KEY,JSON.stringify(this.auth));this.state=null;this.accept(value.state);this.events();
  }
  send(message){
    message=structuredClone(message);
    if(message.holeIndex!==undefined)message={...message,resetVersion:message.resetVersion??this.state?.resetVersion??0};
    const auth=this.auth;if(!auth)return Promise.reject(new Error('Join a room first.'));
    const task=this.queue.catch(()=>{}).then(async()=>{const value=await this.request('action',{auth,message});if(value.state)this.accept(value.state);return value;});
    this.queue=task;return task;
  }
  update(message){if(this.busy||!this.connected)return;this.busy=true;this.send(message).catch(error=>this.notify({type:'error',message:error.message})).finally(()=>{this.busy=false;});}
  async leave(){
    try{if(this.auth)await this.send({type:'leave'});}catch{/* Leaving still works when the host has gone offline. */}
    finally{this.stream?.close();this.transport?.close();this.stream=null;this.auth=null;this.state=null;this.connected=false;this.ended=false;this.storage?.removeItem(KEY);this.notify();}
  }
  get me(){return this.state?.players.find(p=>p.id===this.auth?.playerId);}
  get playing(){return !!this.state&&this.state.status!=='lobby';}
}
let instance;
export function multiplayerClient(){return instance??=new MultiplayerClient({transport:new BrowserRoomTransport()});}
