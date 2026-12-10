import {createChampionshipLayout} from './championship-course.js';
import {islandHoleUrl,ISLAND_ROUND_KEY} from './island-round.js';
import {createAdminEquipmentPanel} from './admin-equipment-panel.js';

export const ADMIN_ROUND_KEY='free-golf-admin-island-round-v1';
export function isAdminHoleVisit(href){
  const query=new URL(href).searchParams;
  return query.get('map')==='course18'&&query.get('admin')==='1';
}
export function adminHoleUrl(href,index){
  const url=new URL(href);url.searchParams.delete('holes');url.searchParams.delete('nine');url.searchParams.set('admin','1');
  return islandHoleUrl(url.href,index);
}
// Testing islands uses a separate scorecard; regular nine/eighteen-hole rounds
// and the groundskeeper's club handover keep their own progress.
export function adminRoundStorage(storage){
  const keyFor=key=>key===ISLAND_ROUND_KEY?ADMIN_ROUND_KEY:key;
  return {
    getItem:key=>storage?.getItem(keyFor(key))??null,
    setItem:(key,value)=>storage?.setItem(keyFor(key),value),
    removeItem:key=>storage?.removeItem(keyFor(key)),
  };
}

export function bindPauseAdmin({trigger,panel,main,currentHole=null,onSelectHole,equipment=null}){
  const doc=trigger.ownerDocument,view=doc.createElement('section');
  view.id='pause-admin-panel';view.hidden=true;view.setAttribute('aria-labelledby','pause-admin-title');
  trigger.setAttribute('aria-controls',view.id);trigger.setAttribute('aria-expanded','false');
  const title=doc.createElement('h2');title.id='pause-admin-title';title.textContent='Admin';
  const hint=doc.createElement('p');hint.className='admin-hole-hint';hint.textContent='Jump to a hole';
  const grid=doc.createElement('div');grid.className='admin-hole-grid';grid.setAttribute('role','group');grid.setAttribute('aria-label','All 18 holes');
  for(const [index,hole] of createChampionshipLayout().holes.entries()){
    const button=doc.createElement('button');button.type='button';button.className='admin-hole-button';
    button.setAttribute('aria-label',`Go to hole ${hole.id}: ${hole.name}, par ${hole.par}`);
    if(index===currentHole)button.setAttribute('aria-current','location');
    const number=doc.createElement('b');number.textContent=hole.id;
    const name=doc.createElement('span');name.textContent=hole.name;
    const detail=doc.createElement('small');detail.textContent=`Par ${hole.par} · ${Math.round(hole.length)} m`;
    button.append(number,name,detail);button.addEventListener('click',()=>onSelectHole(index));grid.append(button);
  }
  const back=doc.createElement('button');back.type='button';back.className='pause-button';back.textContent='Back';
  const holes=doc.createElement('section');holes.append(hint,grid);view.append(title);
  const equipmentPanel=equipment?createAdminEquipmentPanel(doc,equipment):null;
  if(equipmentPanel){
    const tabs=doc.createElement('div');tabs.className='admin-section-tabs';tabs.setAttribute('role','group');tabs.setAttribute('aria-label','Admin sections');
    for(const [label,showEquipment] of [['Holes',false],['Equipment',true]]){
      const tab=doc.createElement('button');tab.type='button';tab.textContent=label;tab.setAttribute('aria-pressed',String(!showEquipment));
      tab.addEventListener('click',()=>{
        holes.hidden=showEquipment;equipmentPanel.root.hidden=!showEquipment;
        for(const sibling of tabs.children)sibling.setAttribute('aria-pressed',String(sibling===tab));
        if(showEquipment)equipmentPanel.refresh();
      });tabs.append(tab);
    }
    equipmentPanel.root.hidden=true;view.append(tabs);
  }
  view.append(holes,...(equipmentPanel?[equipmentPanel.root]:[]),back);panel.append(view);
  function open(){
    main.hidden=true;view.hidden=false;panel.classList.add('is-admin');panel.scrollTop=0;
    trigger.setAttribute('aria-expanded','true');
    equipmentPanel?.refresh();
    (holes.hidden?equipmentPanel.root.querySelector('select'):grid.querySelector('[aria-current]')??grid.firstElementChild).focus({preventScroll:true});
  }
  function close({focus=false}={}){
    view.hidden=true;main.hidden=false;panel.classList.remove('is-admin');panel.scrollTop=0;
    trigger.setAttribute('aria-expanded','false');
    if(focus)trigger.focus({preventScroll:true});
  }
  const goBack=()=>close({focus:true});
  const keydown=event=>{
    if(view.hidden||event.code!=='Escape')return;
    event.preventDefault();event.stopPropagation();goBack();
  };
  trigger.addEventListener('click',open);back.addEventListener('click',goBack);doc.addEventListener('keydown',keydown,true);
  return {close,destroy(){close();trigger.removeEventListener('click',open);doc.removeEventListener('keydown',keydown,true);view.remove();}};
}
