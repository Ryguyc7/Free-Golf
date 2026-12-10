import { CLUBS } from './physics.js';

export const CLUB_UNLOCK_KEY='free-golf-unlocked-clubs';
// This player's honorary bonus is granted immediately and survives reloads.
const playerGrants=['hockey'];

export function createClubUnlocks(storage) {
  let saved=[];
  try { const value=JSON.parse(storage?.getItem(CLUB_UNLOCK_KEY)??'[]');if(Array.isArray(value))saved=value; } catch {}
  const unlocked=new Set([...saved,...playerGrants].filter(id=>CLUBS[id]?.unlock));
  const save=()=>{try{storage?.setItem(CLUB_UNLOCK_KEY,JSON.stringify([...unlocked]));}catch{}};
  save();
  return {
    has(id){return !!CLUBS[id]&&(!CLUBS[id].unlock||unlocked.has(id));},
    unlock(id){if(!CLUBS[id]?.unlock)return false;unlocked.add(id);save();return true;},
  };
}
