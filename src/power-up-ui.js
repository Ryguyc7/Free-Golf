import {powerUpIcon} from './power-up-icons.js';
import './power-up-ui.css';
export function createPowerUpUI(slot,{parent=document.getElementById('hud'),onUse=()=>{},onPick=()=>{}}={}){
  const root=document.createElement('div');root.className='power-up-hud';
  const button=document.createElement('button');button.type='button';button.className='power-up-slot';
  button.innerHTML='<span class="power-up-icon"><img alt=""></span><span class="power-up-label"><small>POWER-UP</small><b></b><span class="power-up-status"></span></span><span class="power-up-tip" role="tooltip"></span>';
  const image=button.querySelector('img'),name=button.querySelector('b'),status=button.querySelector('.power-up-status'),tip=button.querySelector('.power-up-tip');
  button.addEventListener('click',onUse);root.append(button);parent.append(root);
  const prompt=document.createElement('button');prompt.type='button';prompt.className='game-interact keeper-interact power-up-prompt';prompt.hidden=true;prompt.addEventListener('click',onPick);document.body.append(prompt);
  const caption=document.createElement('div');caption.className='power-up-use-caption';caption.setAttribute('aria-live','polite');caption.hidden=true;parent.append(caption);
  let previous='';
  return {update({canUse=true,pickup=null,visible=true,using=''}={}){
    root.hidden=!visible;prompt.hidden=!visible||!pickup;
    caption.hidden=!visible||!using;if(caption.textContent!==using)caption.textContent=using;
    if(pickup)prompt.textContent=`E · ${slot.item?'Swap for':'Pick up'} ${pickup.name}`;
    const item=slot.item,key=`${item?.id??''}:${slot.active}:${Math.ceil(slot.remaining)}:${canUse}:${using}`;
    if(key!==previous){
      previous=key;image.src=powerUpIcon(item?.id);name.textContent=item?.name??'Empty';
      status.textContent=using?'Using…':slot.active?`${Math.ceil(slot.remaining)}s remaining`:item?'U · Use':'Find an item';
      button.style.setProperty('--power-up-tint',item?.color??'#e9cf8f');
      button.classList.toggle('active',slot.active);button.disabled=!canUse||!item||slot.active;
      tip.textContent=item?`${item.benefit}. ${item.drawback} Lasts ${item.duration}s.`:'Carry one item. U to use it. Pick up another to swap.';
      button.setAttribute('aria-label',`${item?.name??'Empty power-up slot'}. ${status.textContent}. ${tip.textContent}`);
    }
    button.style.setProperty('--power-up-left',slot.active?`${slot.remaining/slot.item.duration*100}%`:'0%');
  },destroy(){root.remove();prompt.remove();caption.remove();}};
}
