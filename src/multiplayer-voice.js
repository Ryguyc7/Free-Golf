import {createProximityVoice} from './proximity-voice.js';

const sessions=new WeakMap();
export function roomProximityVoice(client){
  const id=client.auth?.playerId;if(!id)return null;
  let session=sessions.get(client);
  if(session?.id===id)return session.voice;
  if(session){session.unsubscribe();session.voice.dispose();}
  const voice=createProximityVoice({localId:id,rtcConfig:client.transport?.rtcConfig,sendSignal:(to,payload)=>client.send({type:'voice',to,...payload})});
  session={id,voice,unsubscribe:null};sessions.set(client,session);
  session.unsubscribe=client.listen(event=>{
    if(client.auth?.playerId!==id){voice.dispose();session.unsubscribe?.();sessions.delete(client);return;}
    voice.syncPeers(client.state?.players??[]);
    if(event.type==='voice')void voice.receiveSignal(event);
  });
  return voice;
}
