// Browsers own Ctrl+W. A beforeunload warning protects the current round when
// the browser does not let the page cancel that shortcut directly.
export function createTabCloseGuard(target){
  let enabled=false;
  const warn=event=>{event.preventDefault();event.returnValue=true;};
  const setEnabled=value=>{
    value=!!value;if(value===enabled)return;
    enabled=value;
    if(enabled)target.addEventListener('beforeunload',warn);
    else target.removeEventListener('beforeunload',warn);
  };
  return {setEnabled,destroy:()=>setEnabled(false)};
}
