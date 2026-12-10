import './course-round.css';
import {relativeScore,holeScoreLabel,scoreTone,latestScoreIndex,HeldScorecard} from './round-scorecard.js';

export {relativeScore} from './round-scorecard.js';

export function createCourseRoundUI({holes,round,onNext,onSelectHole,onOpen,onRestart}){
  const actions=document.createElement('div');actions.id='round-actions';actions.hidden=true;
  const reopen=document.createElement('button');reopen.type='button';reopen.textContent='Scorecard · Hold Tab';
  const next=document.createElement('button');next.type='button';next.textContent='Next hole · N';
  actions.append(reopen,next);document.body.append(actions);
  // This is a HUD region, not a modal dialog: it never takes pointer lock,
  // focus or movement input away from the live game.
  const finish=document.createElement('section');finish.id='round-finish-card';finish.hidden=true;
  finish.setAttribute('role','region');finish.setAttribute('aria-label','Hole completed scorecard');
  finish.innerHTML='<header><small>SCORECARD</small><h2></h2><p class="finish-result" aria-live="polite"></p></header><div class="finish-score-grid"></div><p class="finish-round-summary"></p><footer><button type="button" class="game-interact finish-next">Next hole · N</button><button type="button" class="game-interact finish-close">Close scorecard</button></footer><small class="finish-walk-hint">Hold Tab to view · Release to hide. You can keep walking and looking around.</small>';
  document.body.append(finish);
  const finishTitle=finish.querySelector('h2'),finishResult=finish.querySelector('.finish-result'),finishSummary=finish.querySelector('.finish-round-summary');
  const finishNext=finish.querySelector('.finish-next'),finishClose=finish.querySelector('.finish-close'),finishGrid=finish.querySelector('.finish-score-grid');
  const scoreCells=[];
  for(let start=0;start<holes.length;start+=9){
    const strip=document.createElement('table');strip.setAttribute('aria-label',`Holes ${holes[start].id} to ${holes[Math.min(start+8,holes.length-1)].id}`);
    const head=document.createElement('thead'),holeRow=document.createElement('tr'),body=document.createElement('tbody'),parRow=document.createElement('tr'),scoreRow=document.createElement('tr');
    for(const [row,label] of [[holeRow,'Hole'],[parRow,'Par'],[scoreRow,'You']]){const cell=document.createElement('th');cell.scope='row';cell.textContent=label;row.append(cell);}
    holes.slice(start,start+9).forEach((hole,offset)=>{
      const index=start+offset,cells=[];
      for(const [row,text] of [[holeRow,hole.id],[parRow,hole.par],[scoreRow,'—']]){const cell=document.createElement(row===holeRow?'th':'td');cell.textContent=text;if(row===holeRow)cell.scope='col';row.append(cell);cells.push(cell);}
      const score=document.createElement('span');score.className='score-value';score.textContent='—';cells[2].replaceChildren(score);
      scoreCells.push({index,cells,score});
    });
    head.append(holeRow);body.append(parRow,scoreRow);strip.append(head,body);finishGrid.append(strip);
  }
  const dialog=document.createElement('dialog');dialog.id='course-scorecard';dialog.setAttribute('aria-label',`${holes.length} hole scorecard`);
  const heading=document.createElement('h2');heading.textContent=holes.length===9?(holes[0].id===10?'Back 9':'Front 9'):`${holes.length} Hole Course`;
  const summary=document.createElement('p');summary.className='round-summary';
  const table=document.createElement('table');
  const head=document.createElement('thead');head.innerHTML='<tr><th>Hole</th><th>Name</th><th>Par</th><th>Metres</th><th>Strokes</th></tr>';
  const body=document.createElement('tbody');
  const rows=holes.map((hole,index)=>{
    const row=document.createElement('tr'),number=document.createElement('td'),jump=document.createElement('button');
    jump.type='button';jump.textContent=hole.id;jump.setAttribute('aria-label',`Play hole ${hole.id}: ${hole.name}`);
    jump.addEventListener('click',()=>{dialog.close();onSelectHole(index);});number.append(jump);row.append(number);
    for(const value of [hole.name,hole.par,Math.round(hole.length),'—']){
      const cell=document.createElement('td');cell.textContent=value;row.append(cell);
    }
    body.append(row);return row;
  });
  table.append(head,body);
  const scroll=document.createElement('div');scroll.className='scorecard-scroll';scroll.append(table);
  const form=document.createElement('form');form.method='dialog';
  const close=document.createElement('button');close.textContent='Back';close.className='pause-button';form.append(close);
  const restart=document.createElement('button');restart.type='button';restart.textContent='New round';restart.className='pause-button';
  restart.addEventListener('click',()=>{dialog.close();onRestart();});form.prepend(restart);
  dialog.append(heading,summary,scroll,form);document.body.append(dialog);
  let current=0,finished=false,pending=false;
  const heldCard=new HeldScorecard(()=>showFinish(true),closeFinish);
  function render(){
    rows.forEach((row,i)=>{
      row.classList.toggle('current-hole',i===current);
      row.lastChild.textContent=round.strokes[i]??'—';
    });
    summary.textContent=`${round.played} / ${holes.length} played · ${round.total} strokes · ${relativeScore(round.relative)} · Par ${holes.reduce((sum,h)=>sum+h.par,0)}`;
    const strokes=round.strokes[current],last=current===holes.length-1;
    finishTitle.textContent=round.complete?'Round complete':finished?`Hole ${holes[current].id} complete`:'Scorecard';
    finishResult.textContent=strokes==null?`Hole ${holes[current].id} · Par ${holes[current].par}`:`${holeScoreLabel(strokes,holes[current].par)} · ${strokes} ${strokes===1?'stroke':'strokes'} · Par ${holes[current].par}`;
    finishResult.dataset.scoreTone=scoreTone(strokes,holes[current].par);
    finishSummary.textContent=`${round.played} / ${holes.length} holes · ${round.total} strokes · ${relativeScore(round.relative)} overall`;
    const latest=latestScoreIndex(round.strokes,current);
    for(const {index,cells,score} of scoreCells){
      score.textContent=round.strokes[index]??'—';score.dataset.scoreTone=scoreTone(round.strokes[index],holes[index].par);
      score.classList.toggle('latest-score',index===latest);
      if(index===latest)score.setAttribute('aria-label',`${round.strokes[index]} strokes, latest score`);else score.removeAttribute('aria-label');
      for(const cell of cells.slice(0,2))cell.classList.toggle('current-hole',index===current);
    }
    finishNext.hidden=last||!finished;
    next.hidden=last;
  }
  function closeFinish(){finish.hidden=true;pending=false;actions.hidden=!finished;}
  function showFinish(peek=false){if(!finished&&!peek)return;render();pending=false;finish.hidden=false;actions.hidden=true;}
  function releaseTab(){return heldCard.release();}
  function open(){releaseTab();closeFinish();onOpen();render();dialog.showModal();}
  function advance(){if(current===holes.length-1)return;closeFinish();onNext();}
  reopen.addEventListener('click',()=>showFinish());next.addEventListener('click',advance);finishClose.addEventListener('click',closeFinish);finishNext.addEventListener('click',advance);
  const scoreButton=document.getElementById('pause-scorecard');scoreButton.hidden=false;
  scoreButton.addEventListener('click',open);
  return {
    get visible(){return !finish.hidden;},
    setHole(index){current=index;finished=false;pending=false;releaseTab();finish.hidden=true;actions.hidden=true;render();},
    finishHole({defer=false}={}){finished=true;render();pending=defer;if(!defer)showFinish();},
    update({ready=true}={}){if(pending&&ready)showFinish();},
    handleKey(event){
      if(heldCard.press(event))return true;
      if(!finished)return false;
      if(event.code==='KeyN'){event.preventDefault();if(!event.repeat)advance();return true;}
      return false;
    },
    handleKeyUp:event=>heldCard.release(event),
    releaseTab,
    showFinish,closeFinish,open,
    destroy(){actions.remove();finish.remove();dialog.remove();scoreButton.removeEventListener('click',open);scoreButton.hidden=true;},
  };
}
