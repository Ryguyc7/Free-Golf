export function createGroundskeeperDialogue({parent=document.body,onAdvance,onClose,onInteract}){
  const prompt=document.createElement('button');prompt.className='game-interact keeper-interact';prompt.type='button';prompt.hidden=true;
  prompt.textContent='E · Talk to groundskeeper';prompt.addEventListener('click',onInteract);parent.append(prompt);
  const root=document.createElement('section');root.className='keeper-dialogue';root.hidden=true;
  root.setAttribute('aria-label','Conversation with the groundskeeper');
  root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');
  root.innerHTML='<div class="keeper-speaker">The Groundskeeper <span>Course caretaker · expert napper</span></div><button class="keeper-close" aria-label="Leave conversation">×</button><p class="keeper-words" aria-live="polite"></p><div class="keeper-footer"><span class="keeper-page"></span><button class="game-interact keeper-next">Continue <kbd>E / Space</kbd></button></div>';
  parent.append(root);const words=root.querySelector('.keeper-words'),page=root.querySelector('.keeper-page'),next=root.querySelector('.keeper-next');
  let shownLine=null,wordAnimations=[];
  const clearReveal=()=>{for(const animation of wordAnimations)animation.cancel();wordAnimations=[];};
  function showLine(text,animate){
    clearReveal();words.replaceChildren();
    if(!animate||window.matchMedia('(prefers-reduced-motion: reduce)').matches){words.textContent=text;return;}
    // Reserve the complete line's layout up front so the panel and wrapping
    // stay still. Assistive readers receive the sentence once, not each word.
    const accessible=document.createElement('span');accessible.className='keeper-line-accessible';accessible.textContent=text;
    const visual=document.createElement('span');visual.setAttribute('aria-hidden','true');words.append(accessible,visual);
    let index=0;
    for(const token of text.match(/\S+|\s+/g)??[]){
      if(/^\s+$/.test(token)){visual.append(document.createTextNode(token));continue;}
      const word=document.createElement('span');word.className='keeper-word';word.textContent=token;visual.append(word);
      wordAnimations.push(word.animate([{opacity:0},{opacity:1}],{
        duration:220,delay:index++*80,easing:'ease-out',fill:'both',
      }));
    }
  }
  function finishReveal(){
    if(!wordAnimations.some(animation=>animation.playState!=='finished'))return false;
    for(const animation of wordAnimations)animation.finish();return true;
  }
  next.addEventListener('click',onAdvance);root.querySelector('.keeper-close').addEventListener('click',onClose);
  return {finishReveal,setAvailable(available,needsClubs=false,canTrade=false){prompt.hidden=!available;prompt.textContent=needsClubs?'E · Pick up clubs':'E · Talk to groundskeeper';},show(state,{needsClubs=false,canTrade=false}={}){prompt.hidden=true;root.hidden=false;document.body.classList.add('keeper-talking');
    // "…hm?" is a real first page. Finishing the wake-up only enables
    // Continue; it never replaces that page or restarts its fade.
    const last=state.index===state.lines.length-1;
    const text=last&&needsClubs?'Here’s your bag: one driver, one wedge and one putter. Each has its own little quirk. Go give that ball on the tee a try.':last&&canTrade?'Fancy a different set? I’ll pick another driver, wedge and putter for you. You play with what I give you.':state.lines[state.index],line=`${state.index}:${text}`;
    if(line!==shownLine){shownLine=line;showLine(text,true);}
    page.textContent=state.phase==='waking'?'Waking up…':`${state.index+1} / ${state.lines.length}`;
    next.disabled=state.phase!=='talking';next.firstChild.textContent=last?(needsClubs?'Pick up clubs ':canTrade?'Trade clubs ':'See you around '):'Continue ';
  },hide(){clearReveal();shownLine=null;words.replaceChildren();root.hidden=true;document.body.classList.remove('keeper-talking');},destroy(){clearReveal();root.remove();prompt.remove();document.body.classList.remove('keeper-talking');}};
}
