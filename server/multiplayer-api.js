import {MultiplayerRooms} from './multiplayer-rooms.js';

export function createMultiplayerApi({rooms=new MultiplayerRooms()}={}){
  const connections=new Set();
  const middleware=async(req,res,next=()=>{res.writeHead(404);res.end();})=>{
    const url=new URL(req.url,'http://game.local');if(!url.pathname.startsWith('/api/multiplayer/'))return next();
    const send=(status,value)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(value));};
    // Same-origin game clients only; never allow another website to post turns.
    try{
      if(req.headers.origin&&new URL(req.headers.origin).host!==req.headers.host)return send(403,{error:'Use the same game server.'});
      rooms.prune();const action=url.pathname.split('/').at(-1);
      if(req.method==='GET'&&action==='events'){
        const auth=Object.fromEntries(url.searchParams);rooms.authenticate(auth);
        res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache, no-transform','Connection':'keep-alive','X-Accel-Buffering':'no'});res.flushHeaders?.();connections.add(res);
        const unsubscribe=rooms.subscribe(auth,event=>{if(event.type!=='voice'||event.to===auth.playerId)res.write(`data: ${JSON.stringify(event)}\n\n`);});
        const heartbeat=setInterval(()=>res.write(': keepalive\n\n'),15000);heartbeat.unref?.();
        req.on('close',()=>{clearInterval(heartbeat);unsubscribe();connections.delete(res);const grace=setTimeout(()=>rooms.disconnect(auth),8000);grace.unref?.();});return;
      }
      if(req.method!=='POST')return send(405,{error:'Use a game action.'});
      let body='';for await(const chunk of req){body+=chunk;if(body.length>16384)throw new Error('Room message too large.');}
      const value=JSON.parse(body||'{}');
      if(action==='create')return send(200,rooms.create(value));
      if(action==='join')return send(200,rooms.join(value));
      const {room}=rooms.authenticate(value.auth);
      if(action==='state')return send(200,{state:rooms.snapshot(room)});
      if(action==='action')return send(200,{state:rooms.act(value.auth,value.message)});
      return send(404,{error:'Room action not found.'});
    }catch(error){if(!res.headersSent)send(400,{error:error.message});else res.end();}
  };
  return {middleware,rooms,close(){for(const res of connections)res.end();connections.clear();}};
}
