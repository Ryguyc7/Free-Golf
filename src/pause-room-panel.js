import './multiplayer.css';
import './pause-room-panel.css';

export function createMultiplayerUI(client,{onOpen,onClose,getStyle,onNavigate,onRestart,onPromote}={}){
  const pause=document.getElementById('pause-menu');pause.classList.add('has-room-panel');
  const root=document.createElement('aside');root.className='pause-room-panel';root.setAttribute('aria-label','Multiplayer room');
  root.innerHTML=`<header><small>PLAY TOGETHER</small><h3>Multiplayer</h3></header>
    <section data-entry>
      <label>Your name<input data-name maxlength="24" value="Golfer" autocomplete="nickname"></label>
      <div class="room-host-fields"><label>Round<select data-holes aria-label="Round"><option value="18">18 holes</option><option value="9">Front 9</option></select></label><button type="button" data-create>Host game</button></div>
      <div class="room-join-fields"><label>Room code<input data-code maxlength="6" autocomplete="off" placeholder="ABC123"></label><button type="button" data-join>Join</button></div>
      <p class="room-hint">Share a code or invite your friends.</p>
    </section>
    <section data-room hidden>
      <div class="room-code-row"><strong data-code-label></strong><button type="button" data-invite>Copy invite</button></div>
      <ul data-roster aria-label="Players"></ul>
      <p class="room-round-status" data-round></p>
      <div class="room-actions"><button type="button" data-start>Start round</button><button type="button" data-next>Next hole</button><button type="button" data-pickup>Pick up ball · 12 strokes</button><button type="button" data-restart>Restart hole</button><button type="button" data-leave>Leave game</button></div>
    </section>
    <div data-voice></div><p class="room-error" data-error role="status"></p>`;
  pause.append(root);const $=selector=>root.querySelector(selector),error=$('[data-error]');
  const hud=document.createElement('section');hud.className='multiplayer-turn';hud.setAttribute('aria-live','polite');hud.hidden=true;
  hud.innerHTML='<small></small><strong></strong><span></span>';document.getElementById('hud').append(hud);
  let working=false,lastKey='';
  try{$('[data-name]').value=localStorage.getItem('free-golf-player-name')||'Golfer';}catch{}
  try{const code=new URL(location.href).searchParams.get('join');if(/^[A-F0-9]{6}$/i.test(code??''))$('[data-code]').value=code.toUpperCase();}catch{}
  async function action(task){
    if(working)return;working=true;root.classList.add('working');error.textContent='';
    try{await task();}catch(reason){error.textContent=reason.message;}finally{working=false;root.classList.remove('working');render();}
  }
  const identity=()=>{const name=$('[data-name]').value;try{localStorage.setItem('free-golf-player-name',name);}catch{}return {name,style:getStyle?.()??{}};};
  $('[data-create]').onclick=()=>action(()=>client.enter('create',{...identity(),holes:Number($('[data-holes]').value)}));
  $('[data-join]').onclick=()=>action(()=>client.enter('join',{...identity(),code:$('[data-code]').value.trim().toUpperCase()}));
  $('[data-start]').onclick=()=>action(()=>client.send({type:'start'}));
  $('[data-next]').onclick=()=>action(()=>client.send({type:'next'}));
  $('[data-pickup]').onclick=()=>action(()=>client.send({type:'pickup',holeIndex:client.state.holeIndex}));
  $('[data-restart]').onclick=()=>onRestart?.();
  $('[data-leave]').onclick=()=>action(async()=>{await client.leave();onNavigate?.();});
  $('[data-invite]').onclick=()=>action(async()=>{
    const url=new URL(location.href);url.searchParams.set('map','island');
    for(const key of ['mp','hole','holes','nine','admin'])url.searchParams.delete(key);url.searchParams.set('join',client.state.code);
    try{await navigator.clipboard.writeText(url.href);error.textContent='Invite copied';}catch{error.textContent=`Share code ${client.state.code}`;}
  });
  root.addEventListener('keydown',event=>{if(event.code!=='Tab'&&event.code!=='Escape')event.stopPropagation();});
  function render(){
    const room=client.state,me=client.auth?.playerId,host=room?.hostId===me;
    $('[data-entry]').hidden=!!room;$('[data-room]').hidden=!room;
    if(room){
      $('[data-code-label]').textContent=room.code;
      $('[data-roster]').replaceChildren(...room.players.map(player=>{
        const row=document.createElement('li'),label=document.createElement('div'),name=document.createElement('strong'),status=document.createElement('small');
        name.textContent=`${player.name}${player.id===me?' (you)':''}`;
        status.textContent=player.id===room.hostId?'Host':player.connected?(room.status==='lobby'?'Connected':player.ready?'Ready':'Loading…'):'Reconnecting…';
        label.append(name,status);row.append(label);row.classList.toggle('room-host',player.id===room.hostId);
        if(host&&player.id!==me&&player.connected){
          const promote=document.createElement('button');promote.type='button';promote.className='room-promote';promote.textContent='Make host';promote.setAttribute('aria-label',`Make ${player.name} host`);
          promote.disabled=working||!onPromote;promote.onclick=()=>action(()=>onPromote(player.id));row.append(promote);
        }return row;
      }));
      $('[data-round]').textContent=client.ended?'The host closed this room.':room.status==='lobby'?`${room.holes} holes · Together in the playground`:room.status==='complete'?'Round complete':`Hole ${room.holeIndex+1} / ${room.holes}${room.status==='hole-complete'?' · Everyone finished':''}`;
      $('[data-start]').hidden=room.status!=='lobby'||!host;$('[data-start]').disabled=!client.connected||room.players.filter(p=>p.connected).length<2;
      $('[data-next]').hidden=room.status!=='hole-complete'||!host;$('[data-next]').textContent=room.holeIndex+1>=room.holes?'Finish round':'Next hole';
      $('[data-pickup]').hidden=room.status!=='playing'||room.phase!=='aiming'||room.turnId!==me;
      $('[data-restart]').hidden=!client.playing||client.ended;
      $('[data-restart]').disabled=working||!client.connected||!['aiming','finished'].includes(room.phase);
    }
    hud.hidden=!room||room.status==='lobby'&&!client.ended;
    if(room){
      const up=room.players.find(p=>p.id===room.turnId),you=room.turnId===me;
      const key=`${room.status}:${room.phase}:${room.turnId}:${up?.strokes}:${client.connected}:${client.ended}`;
      if(key!==lastKey){lastKey=key;hud.querySelector('small').textContent=client.ended?'ROOM CLOSED':!client.connected?'RECONNECTING…':room.phase==='loading'?'WAITING FOR GOLFERS':room.status==='hole-complete'?'HOLE COMPLETE':room.status==='complete'?'ROUND COMPLETE':you?'YOUR TURN':'UP NOW';
        hud.querySelector('strong').textContent=client.ended?'Leave this room from Pause':up?.name??(host?'Continue from Pause':'Waiting for the host');
        hud.querySelector('span').textContent=client.ended?'':up?`${room.phase==='rolling'?'Ball in play':`Shot ${up.strokes+1}`} · ${you?'Your ball only':'Walk around while you wait'}`:'';hud.classList.toggle('your-turn',you&&!client.ended);}
    }
  }
  const off=client.listen(event=>{if(event.type==='error')error.textContent=event.message;if(event.type!=='update'&&event.type!=='voice')render();});
  return {get active(){return false;},voiceParent:$('[data-voice]'),
    open(){onOpen?.();render();(client.state?$('[data-invite]'):$('[data-name]')).focus({preventScroll:true});},close(){onClose?.();},render,
    destroy(){off();root.remove();hud.remove();pause.classList.remove('has-room-panel');},
  };
}
