import {CLUB_VARIANTS} from './club-variants.js';

// The keeper chooses story equipment; unrestricted modes can try every finish.
export function createClubVariantPicker({anchor,equipment,access,getClub,onChange}){
  const root=document.createElement('div');root.className='club-variant-options';
  const label=document.createElement('label');label.textContent='Club variant';
  const select=document.createElement('select');select.setAttribute('aria-label','Club variant');label.append(select);
  const details=document.createElement('p');details.style.cssText='font-size:12px;line-height:1.6;margin:8px 0 14px';details.setAttribute('aria-live','polite');
  root.append(label,details);anchor.closest('label').after(root);
  function refresh(){
    const id=getClub(),variants=Object.values(CLUB_VARIANTS[id]??{}),selected=equipment.variant(id)??variants[0];
    root.hidden=!equipment.available;
    select.replaceChildren(...variants.map(variant=>new Option(variant.name,variant.id)));
    select.value=selected?.id??'';select.disabled=equipment.required||!access.has(id);
    const text=selected?`${selected.traits.join(' · ')}. ${selected.summary} Tip: ${selected.tip}`:'';
    details.textContent=(equipment.required?'Chosen by the groundskeeper. Trade with him for another set. ':'')+text;
  }
  select.addEventListener('change',()=>{
    const id=getClub();if(!access.has(id)||!equipment.selectVariant(id,select.value))return;
    onChange();refresh();
  });
  refresh();return {refresh,destroy(){root.remove();}};
}
