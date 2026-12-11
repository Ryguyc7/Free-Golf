import './multiplayer.css';

export function createMultiplayerUI(client,{onOpen,onClose,getStyle,onNavigate}={}){
  const button=document.createElement('button');button.className='pause-button';button.textContent='Multiplayer';button.type='button';
  document.getElementById('pause-main').insertBefore(button,document.getElementById('pause-options'));
  const root=document.createElement('section');root.className='multiplayer-panel';root.hidden=true;
  root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');root.setAttribute('aria-label','Multiplayer');
  root.innerHTML=`<div class="multiplayer-card">
    <header><small>PLAY TOGETHER</small><h2>Multiplayer</h2><button type="button" data-close aria-label="Close multiplayer">×</button></header>
    <div data-entry><label>Your name<input data-name maxlength="24" value="Golfer" autocomplete="nickname"></label>
      <label>Round<select data-holes aria-label="Round"><option value="18">18 holes</option><option value="9">Front 9</option></select></label>
      <button type="button" data-create>Host a game</button>
      <div class="multiplayer-join"><label>Room code<input data-code maxlength="6" autocomplete="off" placeholder="ABC123"></label><button type="button" data-join>Join game</button></div>
      <p>Host here and share your room code. Friends can join from the game link. Keep the host’s game open.</p>
    </div>
    <div data-room hidden><p class="multiplayer-code"></p><p data-server></p><button type="button" data-invite>Copy invite link</button>
      <ul data-roster></ul><p data-round></p><button type="button" data-start>Start round</button><button type="button" data-next>Next hole</button>
      <button type="button" data-pickup>Pick up ball · 12 strokes</button><button type="button" data-return>Return to game</button><button type="button" data-leave>Leave room</button>
    </div><p data-error role="status"></p></div>`;
  document.body.append(root);const $=selector=>root.querySelector(selector),error=$('[data-error]');
  const hud=document.createElement('section');hud.className='multiplayer-turn';hud.setAttribute('aria-live','polite');hud.hidden=true;
  hud.innerHTML='<small></small><strong></strong><span></span>';document.getElementById('hud').append(hud);
  let active=false,lastKey='',working=false;
  try{$('[data-name]').value=localStorage.getItem('free-golf-player-name')||'Golfer';}catch{}
  try{const code=new URL(location.href).searchParams.get('join');if(/^[A-F0-9]{6}$/i.test(code??''))$('[data-code]').value=code.toUpperCase();}catch{}
  function close(){active=false;root.hidden=true;onClose?.();}
  function open(){active=true;root.hidden=false;onOpen?.();render();$('[data-close]').focus();}
  async function action(task){
    if(working)return;working=true;error.textContent='Connecting…';root.classList.add('working');
    try{await task();if(error.textContent==='Connecting…')error.textContent='';}catch(reason){error.textContent=reason.message;}
    finally{working=false;root.classList.remove('working');render();}
  }
  const identity=()=>{const name=$('[data-name]').value;try{localStorage.setItem('free-golf-player-name',name);}catch{}return {name,style:getStyle?.()??{}};};
  $('[data-create]').onclick=()=>action(()=>client.enter('create',{...identity(),holes:Number($('[data-holes]').value)}));
  $('[data-join]').onclick=()=>action(()=>client.enter('join',{...identity(),code:$('[data-code]').value.trim().toUpperCase()}));
  $('[data-start]').onclick=()=>action(()=>client.send({type:'start'}));
  $('[data-next]').onclick=()=>action(()=>client.send({type:'next'}));
  $('[data-pickup]').onclick=()=>action(()=>client.send({type:'pickup',holeIndex:client.state.holeIndex}));
  $('[data-leave]').onclick=()=>action(async()=>{await client.leave();close();onNavigate?.();});
  $('[data-invite]').onclick=()=>action(async()=>{
    const url=new URL(location.href);url.searchParams.set('map','island');
    for(const key of ['mp','hole','holes','nine','admin'])url.searchParams.delete(key);url.searchParams.set('join',client.state.code);
    try{await navigator.clipboard.writeText(url.href);error.textContent='Invite link copied';}catch{error.textContent=`Share room code ${client.state.code}`;}
  });
  $('[data-close]').onclick=$('[data-return]').onclick=close;button.onclick=open;
  root.addEventListener('keydown',event=>{
    event.stopPropagation();if(event.code==='Escape'){event.preventDefault();close();return;}
    if(event.code==='Tab'){
      const fields=[...root.querySelectorAll('button,input,select')].filter(el=>!el.disabled&&el.getClientRects().length),first=fields[0],last=fields.at(-1);
      if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
      else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
    }
  });
  function render(){
    const room=client.state,me=client.auth?.playerId,host=room?.hostId===me;
    $('[data-entry]').hidden=!!room;$('[data-room]').hidden=!room;
    if(room){
      $('.multiplayer-code').textContent=`ROOM ${room.code}`;
      $('[data-server]').textContent=client.transport?'Hosted in your browser · Keep this game open':`Game server: ${location.host}`;
      $('[data-roster]').replaceChildren(...room.players.map(player=>{
        const row=document.createElement('li'),score=player.scores.filter(Number.isFinite).reduce((a,b)=>a+b,0);
        row.textContent=`${player.name}${player.id===me?' (you)':''}${player.id===room.hostId?' · Host':''} · ${player.connected?(room.status==='lobby'?'Connected':player.ready?'Ready':'Loading…'):'Reconnecting…'}${score?` · ${score} strokes`:''}`;return row;
      }));
      $('[data-round]').textContent=client.ended?'The host closed this room.':room.status==='lobby'?`You're together in the playground · ${room.holes} holes when the host starts.`:room.status==='complete'?'Round complete!':`Hole ${room.holeIndex+1} / ${room.holes}${room.status==='hole-complete'?' · Everyone finished':''}`;
      $('[data-start]').hidden=client.ended||room.status!=='lobby'||!host;$('[data-start]').disabled=!client.connected||room.players.filter(p=>p.connected).length<2;
      $('[data-next]').hidden=client.ended||room.status!=='hole-complete'||!host;$('[data-next]').textContent=room.holeIndex+1>=room.holes?'Finish round':'Next hole';
      $('[data-pickup]').hidden=client.ended||room.status!=='playing'||room.phase!=='aiming'||room.turnId!==me;
      $('[data-invite]').hidden=client.ended;
    }
    hud.hidden=!room||room.status==='lobby'&&!client.ended;
    if(room){
      const up=room.players.find(p=>p.id===room.turnId),you=room.turnId===me;
      const key=`${room.status}:${room.phase}:${room.turnId}:${up?.strokes}:${client.connected}:${client.ended}`;
      if(key!==lastKey){
        lastKey=key;hud.querySelector('small').textContent=client.ended?'ROOM CLOSED':!client.connected?'RECONNECTING…':room.phase==='loading'?'WAITING FOR GOLFERS':room.status==='hole-complete'?'HOLE COMPLETE':room.status==='complete'?'ROUND COMPLETE':you?'YOUR TURN':'UP NOW';
        hud.querySelector('strong').textContent=client.ended?'Open Multiplayer to leave':up?.name??(host?'Open Multiplayer to continue':'Waiting for the host');
        hud.querySelector('span').textContent=client.ended?'':up?`${room.phase==='rolling'?'Ball in play':`Shot ${up.strokes+1}`} · ${you?'Your ball only':'You can walk around while you wait'}`:'';
        hud.classList.toggle('your-turn',you&&!client.ended);
      }
    }
  }
  const unsubscribe=client.listen(event=>{if(event.type==='error')error.textContent=event.message;if(event.type!=='update')render();});
  return {get active(){return active;},open,close,render,destroy(){unsubscribe();button.remove();root.remove();hud.remove();}};
}
