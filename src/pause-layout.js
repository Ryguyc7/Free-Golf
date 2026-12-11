import './pause-layout.css';

export function createPauseLayout({pause,hud,settings,onResume}){
  const retries=pause.querySelector('.shot-retries'),breakfast=document.getElementById('retry-breakfast'),mulligan=document.getElementById('retry-mulligan');
  retries.classList.add('shot-retry-hud');retries.hidden=true;hud.querySelector('.shot-corner').prepend(retries);
  document.getElementById('retry-info').hidden=true;
  for(const [button,key,tip] of [[breakfast,'B','Replay the opening tee shot without a stroke.'],[mulligan,'M','Replay your last shot without a stroke. Once per round.']]){
    button.dataset.key=key;button.setAttribute('aria-keyshortcuts',key);button.title=`${tip} Press ${key}.`;
  }
  const sections=[...settings.querySelectorAll('.option-section')];
  const content=title=>sections.find(section=>section.querySelector('summary')?.textContent.trim()===title)?.querySelector('.option-section-content');
  const fullscreen=document.getElementById('fullscreen-toggle');
  document.getElementById('pause-options').after(fullscreen);
  const course=document.getElementById('pause-course');course.classList.add('pause-option-action');content('Course & practice')?.append(course);
  const home=document.getElementById('pause-home');home.classList.add('pause-home-action');
  document.getElementById('pause-main').append(home);
  document.getElementById('pause-credits').hidden=true;
  const admin=document.getElementById('pause-admin');admin.classList.add('pause-secondary-action');
  let retryKey='';
  const keepFocus=event=>{
    if(!pause.classList.contains('is-open'))return;
    if(event.code==='Escape'){event.preventDefault();event.stopPropagation();onResume();return;}
    if(event.code!=='Tab')return;
    const fields=[...pause.querySelectorAll('button,input,select,summary,[tabindex="0"]')].filter(el=>!el.disabled&&!el.hidden&&el.getClientRects().length);
    const first=fields[0],last=fields.at(-1);
    if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}
    else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
  };
  pause.addEventListener('keydown',keepFocus);
  return {
    updateRetries({allowed,breakfastAvailable,mulliganAvailable,breakfastUsed,mulliganUsed,scoredRound=false}){
      const key=[allowed,breakfastAvailable,mulliganAvailable,breakfastUsed,mulliganUsed,scoredRound].join(':');if(key===retryKey)return;retryKey=key;
      retries.hidden=!allowed;
      breakfast.disabled=!allowed||!breakfastAvailable;mulligan.disabled=!allowed||!mulliganAvailable;
      breakfast.textContent=breakfastUsed?'Breakfast used':'Breakfast ball';mulligan.textContent=mulliganUsed?'Mulligan used':'Mulligan';
      breakfast.setAttribute('aria-label',`${breakfast.textContent} (B)`);mulligan.setAttribute('aria-label',`${mulligan.textContent} (M)`);
      if(scoredRound){breakfast.title=mulligan.title='Free shot retries are unavailable in scored rounds.';}
    },
    destroy(){pause.removeEventListener('keydown',keepFocus);retries.remove();},
  };
}
