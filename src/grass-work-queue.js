// A toroidal grass slot can be reused again before its previous job runs.
// Replacing that slot's queued coordinates ensures only the latest cell wins.
export function createGrassWorkQueue(side,fill,{now=()=>performance.now()}={}){
  const pending=new Map();
  return {
    get size(){return pending.size;},
    add(x,z){const sx=(x%side+side)%side,sz=(z%side+side)%side;pending.set(sz*side+sx,{x,z});},
    drain(budgetMs=Infinity){
      const start=now();let completed=0;
      for(const [slot,{x,z}] of pending){
        fill(x,z);pending.delete(slot);completed++;
        if(completed%8===0&&now()-start>=budgetMs)break;
      }
      return completed;
    },
  };
}
