import './credits.css';

export function bindCredits({dialog,buttons,onOpen=()=>{}}){
  let trigger=null;
  const open=event=>{
    if(dialog.open)return;
    trigger=event.currentTarget;onOpen();dialog.showModal();
  };
  const restoreFocus=()=>{if(trigger?.isConnected)trigger.focus({preventScroll:true});};
  const keepKeysInDialog=event=>event.stopPropagation();
  for(const button of buttons)button.addEventListener('click',open);
  dialog.addEventListener('close',restoreFocus);
  dialog.addEventListener('keydown',keepKeysInDialog);
  return {destroy(){
    for(const button of buttons)button.removeEventListener('click',open);
    dialog.removeEventListener('close',restoreFocus);
    dialog.removeEventListener('keydown',keepKeysInDialog);
    if(dialog.open)dialog.close();
  }};
}
