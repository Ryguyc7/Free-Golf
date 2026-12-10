import {CourseRound,createChampionshipLayout} from './championship-course.js';

export const ROUND_HISTORY_KEY='free-golf-round-history-v1';
export const newRoundHistoryId=()=>globalThis.crypto?.randomUUID?.()??`${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

export function roundFormat(holeIds){
  return holeIds.length===18?'18 holes':holeIds[0]===10?'Back nine':'Front nine';
}

function cleanRecord(value){
  if(!value||typeof value.id!=='string'||!Number.isFinite(value.completedAt))return null;
  const {holeIds,pars,strokes}=value;
  if(!Array.isArray(holeIds)||![9,18].includes(holeIds.length)||!Array.isArray(pars)||!Array.isArray(strokes)||pars.length!==holeIds.length||strokes.length!==holeIds.length)return null;
  if(!holeIds.every((id,i)=>Number.isInteger(id)&&id>=1&&id<=18&&(!i||id===holeIds[i-1]+1)))return null;
  if(holeIds.length===9&&![1,10].includes(holeIds[0]))return null;
  if(!pars.every(p=>Number.isInteger(p)&&p>=3&&p<=5)||!strokes.every(s=>Number.isInteger(s)&&s>=1))return null;
  const total=strokes.reduce((a,b)=>a+b,0),par=pars.reduce((a,b)=>a+b,0);
  return {id:value.id,completedAt:value.completedAt,holeIds:[...holeIds],pars:[...pars],strokes:[...strokes],total,par,relative:total-par,format:roundFormat(holeIds)};
}

export function readRoundHistory(storage){
  try{
    const saved=JSON.parse(storage?.getItem(ROUND_HISTORY_KEY)??'null');
    if(saved?.version!==1||!Array.isArray(saved.rounds))return [];
    const unique=new Map();for(const item of saved.rounds){const round=cleanRecord(item);if(round&&!unique.has(round.id))unique.set(round.id,round);}
    return [...unique.values()];
  }catch{return [];}
}

export function recordRoundHistory(round,storage,completedAt=Date.now()){
  if(!round?.complete||![9,18].includes(round.holes.length))return false;
  round.historyId??=newRoundHistoryId();
  const record=cleanRecord({id:round.historyId,completedAt,holeIds:round.holes.map(h=>h.id),pars:round.holes.map(h=>h.par),strokes:round.strokes});
  if(!record)return false;
  const rounds=readRoundHistory(storage);if(rounds.some(item=>item.id===record.id))return false;
  try{if(!storage?.setItem)return false;storage.setItem(ROUND_HISTORY_KEY,JSON.stringify({version:1,rounds:[...rounds,record]}));return true;}catch{return false;}
}

// Import the one completed scorecard an older game version may still retain.
// A stable ID is written back so revisiting the hub cannot add it twice.
export function archiveSavedRound(session,history,key){
  try{
    const saved=JSON.parse(session?.getItem(key)??'null');
    if(saved?.version!==1||!Array.isArray(saved.strokes)||![9,18].includes(saved.strokes.length)||!saved.strokes.every(s=>Number.isInteger(s)&&s>0))return false;
    const all=createChampionshipLayout().holes,ids=saved.holeIds??all.slice(0,saved.strokes.length).map(h=>h.id);
    const holes=ids.map(id=>all.find(h=>h.id===id));if(holes.some(h=>!h)||holes.length!==saved.strokes.length)return false;
    const round=new CourseRound(holes);round.historyId=typeof saved.historyId==='string'?saved.historyId:newRoundHistoryId();
    saved.strokes.forEach((score,i)=>round.record(i,score));
    if(!saved.historyId){saved.historyId=round.historyId;session.setItem(key,JSON.stringify(saved));}
    return recordRoundHistory(round,history);
  }catch{return false;}
}

export function rankedRoundHistory(rounds,format='All rounds'){
  const order=['18 holes','Front nine','Back nine'];
  const shown=rounds.filter(round=>format==='All rounds'||round.format===format).sort((a,b)=>
    order.indexOf(a.format)-order.indexOf(b.format)||a.total-b.total||a.completedAt-b.completedAt);
  const ranks=new Map();return shown.map(round=>{const rank=(ranks.get(round.format)??0)+1;ranks.set(round.format,rank);return {...round,rank};});
}

export function roundLeaderboardHighlights(rounds,limit=6){
  const ranked=rankedRoundHistory(rounds),selected=ranked.filter(round=>round.rank<=2).slice(0,limit);
  for(const round of ranked)if(selected.length<limit&&!selected.includes(round))selected.push(round);
  return selected.sort((a,b)=>ranked.indexOf(a)-ranked.indexOf(b));
}

export const roundRelative=relative=>relative===0?'E':relative>0?`+${relative}`:String(relative);

