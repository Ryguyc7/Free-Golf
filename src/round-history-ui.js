import {readRoundHistory,rankedRoundHistory,roundRelative} from './round-history.js';
import './round-history-ui.css';

export function createRoundHistoryUI({storage,onOpen=()=>{},onClose=()=>{}}={}){
  const dialog=document.createElement('dialog');dialog.id='round-history-leaderboard';dialog.setAttribute('aria-labelledby','round-history-title');
  dialog.innerHTML='<header><small>YOUR GOLF JOURNAL</small><h2 id="round-history-title">Round leaderboard</h2><p class="round-history-summary"></p></header><label class="round-history-filter">Show<select aria-label="Round leaderboard format"><option>All rounds</option><option>18 holes</option><option>Front nine</option><option>Back nine</option></select></label><div class="round-history-scroll"><table><thead><tr><th scope="col">Rank</th><th scope="col">Round</th><th scope="col">Played</th><th scope="col">Par</th><th scope="col">Strokes</th><th scope="col">Score</th></tr></thead><tbody></tbody></table><p class="round-history-empty"></p></div><footer><span>Separate rankings for each course length.</span><button type="button">Back to the course</button></footer>';
  const select=dialog.querySelector('select'),body=dialog.querySelector('tbody'),empty=dialog.querySelector('.round-history-empty'),summary=dialog.querySelector('.round-history-summary');
  function render(){
    const rounds=readRoundHistory(storage),ranked=rankedRoundHistory(rounds,select.value);
    summary.textContent=`${rounds.length} completed ${rounds.length===1?'round':'rounds'} · Saved on this browser`;
    body.replaceChildren();empty.hidden=ranked.length>0;dialog.querySelector('table').hidden=!ranked.length;
    empty.textContent=rounds.length?'No completed rounds in this format yet.':'Your first score is waiting. Finish a 9 or 18 hole round and it will appear here.';
    for(const round of ranked){
      const row=document.createElement('tr');if(round.rank===1)row.className='round-history-best';
      const date=new Date(round.completedAt).toLocaleString(undefined,{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'});
      for(const text of [round.rank,round.format,date,round.par,round.total,roundRelative(round.relative)]){const cell=document.createElement('td');cell.textContent=text;row.append(cell);}
      const details=document.createElement('details'),toggle=document.createElement('summary'),scores=document.createElement('span');
      toggle.textContent='Hole scores';scores.className='round-history-holes';scores.textContent=round.holeIds.map((id,i)=>`H${id}: ${round.strokes[i]} (${roundRelative(round.strokes[i]-round.pars[i])})`).join('  ·  ');
      details.append(toggle,scores);row.children[1].append(details);body.append(row);
    }
  }
  const close=()=>dialog.close();select.addEventListener('change',render);dialog.querySelector('footer button').addEventListener('click',close);
  dialog.addEventListener('close',onClose);
  const keydown=event=>{if(dialog.open&&event.code==='Escape'){event.preventDefault();event.stopImmediatePropagation();close();}};
  document.addEventListener('keydown',keydown,true);document.body.append(dialog);
  return {get active(){return dialog.open;},open(){if(dialog.open)return;render();dialog.showModal();onOpen();},close,
    destroy(){document.removeEventListener('keydown',keydown,true);dialog.remove();}};
}
