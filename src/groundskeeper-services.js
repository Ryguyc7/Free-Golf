import './groundskeeper-services.css';

export function createGroundskeeperServices({parent=document.body,onOpen=()=>{},onClose=()=>{},onSelect=()=>{}}={}){
  const root=document.createElement('section');root.className='keeper-services';root.hidden=true;
  root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');root.setAttribute('aria-labelledby','keeper-services-title');
  root.innerHTML='<div class="keeper-services-panel"><header><small>THE GROUNDSKEEPER</small><h2 id="keeper-services-title">What are you after?</h2><p>The course is yours. You still play with what I give you.</p><button type="button" class="keeper-services-close" aria-label="Leave groundskeeper">×</button></header><div class="keeper-services-options"></div><button type="button" class="game-interact keeper-services-back">See you around · Esc</button></div>';
  const options=root.querySelector('.keeper-services-options');
  let active=false,previousFocus=null,choosingNine=false;
  const back=root.querySelector('.keeper-services-back');
  function render(nine=false){
    choosingNine=nine;options.replaceChildren();
    root.querySelector('h2').textContent=nine?'Which nine?':'What are you after?';
    root.querySelector('header p').textContent=nine?'Pick your half of the course. Bring your given clubs.':'The course is yours. You still play with what I give you.';
    back.textContent=nine?'Back · Esc':'See you around · Esc';
    for(const [id,title,detail] of (nine?[
      ['front','Front 9','Play holes 1–9, starting at the first island.'],
      ['back','Back 9','Play holes 10–18, starting at the tenth island.'],
    ]:[
    ['range','Driving range','Head to the Infinite Fairway and practise with your current set.'],
    ['nine','Play 9 holes','Choose the front nine or back nine islands. Bring your given clubs.'],
    ['eighteen','Play 18 holes','Take on all eighteen islands with your given clubs.'],
    ['gear','Fresh clubs, ball & power-up','Trade for a new three-club set, a fresh ball and a new power-up.'],
    ['multiplayer','Multiplayer','Host a round or join a friend with a room code.'],
    ])){
    const button=document.createElement('button');button.type='button';button.className='keeper-service';button.dataset.service=id;
    const label=document.createElement('strong'),description=document.createElement('span');label.textContent=title;description.textContent=detail;button.append(label,description);options.append(button);
      button.addEventListener('click',()=>{
        if(!active)return;
        if(id==='nine'){render(true);return;}
        hide();if(nine)onSelect('nine',{nine:id});else onSelect(id);
      });
    }
    if(active)options.querySelector('button').focus({preventScroll:true});
  }
  render();parent.append(root);
  function hide(){active=false;root.hidden=true;document.body.classList.remove('keeper-services-open');}
  function close(){if(!active)return;hide();previousFocus?.blur?.();onClose();}
  const goBack=()=>{if(choosingNine)render();else close();};
  root.querySelector('.keeper-services-close').addEventListener('click',close);back.addEventListener('click',goBack);
  function keydown(event){
    if(!active)return;event.stopImmediatePropagation();
    if(event.code==='Escape'){event.preventDefault();goBack();return;}
    if(event.code==='Tab'){
      const buttons=[...root.querySelectorAll('button')],first=buttons[0],last=buttons.at(-1);
      if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
      else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
    }
  }
  document.addEventListener('keydown',keydown,true);
  return {get active(){return active;},open(){if(active)return;previousFocus=document.activeElement;active=true;root.hidden=false;render();document.body.classList.add('keeper-services-open');onOpen();options.querySelector('button').focus({preventScroll:true});},close,
    destroy(){hide();root.remove();document.removeEventListener('keydown',keydown,true);}};
}
