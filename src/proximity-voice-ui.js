import './proximity-voice.css';

// One panel per world; voice itself belongs to the room and survives hole loads.
export function createProximityVoiceUI({voice,parent=document.getElementById('hud'),
  controlsParent=document.getElementById('pause-main')??parent,isPlaying=()=>true,
  document:doc=parent.ownerDocument,window:win=doc.defaultView}={}){
  const root=doc.createElement('section');root.className='proximity-voice-controls';root.setAttribute('aria-label','Proximity voice chat');
  root.innerHTML='<strong>Nearby voices</strong><p>Hold T to talk · Voices fade with distance</p><div class="voice-buttons"><button type="button" data-voice="enable">Enable voice</button><button type="button" data-voice="deafen" disabled>Mute voices</button></div><label>Voice volume<input type="range" min="0" max="100" step="5" value="85" aria-label="Voice volume"></label><p class="voice-error" role="status"></p>';
  const enable=root.querySelector('[data-voice="enable"]'),deafen=root.querySelector('[data-voice="deafen"]'),volume=root.querySelector('input'),error=root.querySelector('.voice-error');
  controlsParent.append(root);
  const hud=doc.createElement('div');hud.className='proximity-voice-hud';hud.setAttribute('role','status');hud.setAttribute('aria-label','Voice chat status');parent.append(hud);
  const off=voice.subscribe(state=>{
    root.classList.toggle('voice-enabled',state.enabled);enable.disabled=state.requesting;
    enable.textContent=state.requesting?'Connecting microphone…':state.enabled?'Turn voice off':'Enable voice';
    deafen.disabled=!state.enabled;deafen.textContent=state.deafened?'Unmute voices':'Mute voices';
    volume.value=String(Math.round(state.volume*100));error.textContent=state.error;error.hidden=!state.error;
    hud.hidden=!state.enabled;hud.classList.toggle('voice-talking',state.talking);
    const speakers=state.peers.filter(peer=>peer.talking).map(peer=>peer.name);
    hud.textContent=state.deafened?'Voices muted':state.talking?'Talking · release T to stop':speakers.length?`${speakers.join(', ')} talking`:'Hold T to talk';
  });
  const toggle=()=>{if(voice.state.enabled||voice.state.requesting)voice.disable();else void voice.enable();};
  enable.addEventListener('click',toggle);
  const toggleDeafen=()=>voice.setDeafened(!voice.state.deafened);deafen.addEventListener('click',toggleDeafen);
  const changeVolume=()=>voice.setVolume(Number(volume.value)/100);volume.addEventListener('input',changeVolume);
  const editing=target=>target?.isContentEditable||['INPUT','TEXTAREA','SELECT'].includes(target?.tagName);
  function keydown(event){
    if(event.code!=='KeyT'||event.ctrlKey||event.metaKey||event.altKey||editing(event.target)||!isPlaying()||!voice.state.enabled)return;
    event.preventDefault();event.stopImmediatePropagation();if(!event.repeat)voice.setTalking(true);
  }
  function keyup(event){if(event.code==='KeyT')voice.setTalking(false);}
  const release=()=>voice.setTalking(false);
  const visibility=()=>{if(doc.hidden)release();};
  doc.addEventListener('keydown',keydown,true);doc.addEventListener('keyup',keyup,true);
  doc.addEventListener('visibilitychange',visibility);win?.addEventListener('blur',release);
  return {root,hud,release,
    update(){if(!isPlaying())release();},
    destroy(){
      release();off();enable.removeEventListener('click',toggle);deafen.removeEventListener('click',toggleDeafen);volume.removeEventListener('input',changeVolume);
      doc.removeEventListener('keydown',keydown,true);doc.removeEventListener('keyup',keyup,true);doc.removeEventListener('visibilitychange',visibility);win?.removeEventListener('blur',release);
      root.remove();hud.remove();
    },
  };
}
