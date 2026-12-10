import { CourseRound, championshipHoleIndex } from './championship-course.js';
import { createRetryState } from './shot-retries.js';
import {newRoundHistoryId} from './round-history.js';

export const ISLAND_ROUND_KEY='free-golf-island-round-v1';
export function islandRoundLength(href){return new URL(href).searchParams.get('holes')==='9'?9:18;}
export function islandRoundStart(href){return islandRoundLength(href)===9&&new URL(href).searchParams.get('nine')==='back'?9:0;}
export function islandHoleFromUrl(href){
  const index=championshipHoleIndex(Number(new URL(href).searchParams.get('hole'))-1);
  const start=islandRoundStart(href);return index>=start&&index<start+islandRoundLength(href)?index:start;
}
export function islandHoleUrl(href,index){
  const url=new URL(href),safe=championshipHoleIndex(index),start=islandRoundStart(href);url.searchParams.set('map','course18');url.searchParams.set('hole',String((safe>=start&&safe<start+islandRoundLength(href)?safe:start)+1));return url.href;
}
export function loadIslandRound(holes,storage){
  const round=new CourseRound(holes);
  round.historyId=newRoundHistoryId();
  try{
    const saved=JSON.parse(storage?.getItem(ISLAND_ROUND_KEY)??'null');
    const sameHoles=Array.isArray(saved?.holeIds)?saved.holeIds.length===holes.length&&saved.holeIds.every((id,i)=>id===holes[i].id):holes[0]?.id===1;
    if(saved?.version===1&&sameHoles&&Array.isArray(saved.strokes)&&saved.strokes.length===holes.length){
      if(typeof saved.historyId==='string')round.historyId=saved.historyId;
      saved.strokes.forEach((value,index)=>round.record(index,value));
      Object.assign(round.retryState,createRetryState(saved.retries));
      if(round.played>0)round.retryState.openingTaken=true;
    }
  }catch{}
  return round;
}
export function saveIslandRound(round,storage){
  try{
    const previous=JSON.parse(storage?.getItem(ISLAND_ROUND_KEY)??'null');
    if(!round.historyId||round.played===0&&previous?.historyId===round.historyId&&previous.strokes?.some(s=>Number.isInteger(s)&&s>0))round.historyId=newRoundHistoryId();
    storage?.setItem(ISLAND_ROUND_KEY,JSON.stringify({version:1,historyId:round.historyId,holeIds:round.holes.map(h=>h.id),strokes:round.strokes,retries:round.retryState}));
  }catch{}
}
