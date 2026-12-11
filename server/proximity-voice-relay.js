// Validate voice signaling separately from game turns. The caller delivers the
// returned event only to `to`, through the recipient's authenticated stream.
export function roomVoiceSignal(room,senderId,message={}){
  const {to}=message,signal=message.signal??message;
  const sender=room.players.find(player=>player.id===senderId&&player.connected);
  const recipient=room.players.find(player=>player.id===to&&player.connected);
  if(!sender||!recipient||to===senderId)throw new Error('Voice is only available between connected golfers in your room.');
  if(!signal||typeof signal!=='object'||Array.isArray(signal))throw new Error('Invalid voice signal.');
  const clean={};
  if(signal.description){
    const {type,sdp}=signal.description;
    if(!['offer','answer'].includes(type)||typeof sdp!=='string'||sdp.length>12000)throw new Error('Invalid voice description.');
    clean.description={type,sdp};
  }
  if(signal.candidate){
    const {candidate,sdpMid,sdpMLineIndex,usernameFragment}=signal.candidate;
    if(typeof candidate!=='string'||candidate.length>2048||(sdpMid!=null&&(typeof sdpMid!=='string'||sdpMid.length>64))||
      (sdpMLineIndex!=null&&(!Number.isInteger(sdpMLineIndex)||sdpMLineIndex<0||sdpMLineIndex>32))||
      (usernameFragment!=null&&(typeof usernameFragment!=='string'||usernameFragment.length>256)))throw new Error('Invalid voice candidate.');
    clean.candidate={candidate,sdpMid:sdpMid??null,sdpMLineIndex:sdpMLineIndex??null};
    if(usernameFragment!=null)clean.candidate.usernameFragment=usernameFragment;
  }
  if(typeof signal.talking==='boolean')clean.talking=signal.talking;
  if(signal.ready===true)clean.ready=true;
  if(!Object.keys(clean).length)throw new Error('Empty voice signal.');
  return {type:'voice',from:senderId,to,...clean};
}
