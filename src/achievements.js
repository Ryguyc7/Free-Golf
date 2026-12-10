export const ACHIEVEMENT_STORAGE_KEY='free-golf-achievements-v1';
export const ACHIEVEMENTS=[
  {id:'flagstick',name:'Flag hunter',description:'Hit a flagstick with the ball.'},
  {id:'first-hole',name:'First cup',description:'Finish your first hole.'},
  {id:'ace',name:'Ace',description:'Get a hole-in-one.'},
  {id:'distance-50',name:'Getting distance',description:'Hit one shot 50 m.',distance:50},
  {id:'distance-150',name:'Long drive',description:'Hit one shot 150 m.',distance:150},
  {id:'distance-250',name:'Big hitter',description:'Hit one shot 250 m.',distance:250},
  {id:'one-club',name:'One-club wonder',description:'Finish a hole using only one club.'},
  {id:'all-holes',name:'Course explorer',description:'Finish every hole.'},
];
const validIds=new Set(ACHIEVEMENTS.map(achievement=>achievement.id));

export class GolfAchievements {
  constructor({storage=null,holeIds=[1,2,3,4,5,6],onUnlock=null}={}){
    this.storage=storage;this.holeIds=new Set(holeIds);this.onUnlock=onUnlock;
    this.unlocked=new Set();this.completedHoles=new Set();this.bestDistance=0;this.saved=null;
    try{
      const saved=JSON.parse(storage?.getItem(ACHIEVEMENT_STORAGE_KEY)??'null');
      if(saved&&saved.version===1){
        for(const id of Array.isArray(saved.unlocked)?saved.unlocked:[])if(validIds.has(id))this.unlocked.add(id);
        for(const id of Array.isArray(saved.completedHoles)?saved.completedHoles:[])if(this.holeIds.has(id))this.completedHoles.add(id);
        if(Number.isFinite(saved.bestDistance)&&saved.bestDistance>=0)this.bestDistance=Math.min(1e7,saved.bestDistance);
      }
    }catch{/* Private browsing or a damaged save never blocks the game. */}
    this.beginHole();
  }

  beginHole({practice=false}={}){
    this.save();this.attempt={practice,strokes:0,clubs:new Set(),completed:false};
  }

  recordStroke(clubId){
    if(this.attempt.completed||typeof clubId!=='string'||!clubId)return;
    this.attempt.strokes++;this.attempt.clubs.add(clubId);
  }

  recordPenalty(){
    if(!this.attempt.completed)this.attempt.strokes++;
  }

  unlock(ids){
    const earned=[];
    for(const id of ids)if(validIds.has(id)&&!this.unlocked.has(id)){
      this.unlocked.add(id);earned.push(ACHIEVEMENTS.find(achievement=>achievement.id===id));
    }
    if(earned.length){this.save();this.onUnlock?.(earned);}
    return earned;
  }

  recordDistance(distance){
    if(this.attempt.practice||!this.attempt.strokes||!Number.isFinite(distance)||distance<0)return [];
    this.bestDistance=Math.max(this.bestDistance,Math.min(1e7,distance));
    return this.unlock(ACHIEVEMENTS.filter(achievement=>achievement.distance&&distance>=achievement.distance).map(achievement=>achievement.id));
  }

  recordPoleHit(){
    if(this.attempt.practice||!this.attempt.strokes)return [];
    return this.unlock(['flagstick']);
  }

  finishHole(holeId){
    const attempt=this.attempt;
    if(attempt.practice||!attempt.strokes||attempt.completed||!this.holeIds.has(holeId))return [];
    attempt.completed=true;this.completedHoles.add(holeId);
    const ids=['first-hole'];
    if(attempt.strokes===1)ids.push('ace');
    if(attempt.clubs.size===1)ids.push('one-club');
    if(this.completedHoles.size===this.holeIds.size)ids.push('all-holes');
    const earned=this.unlock(ids);this.save();return earned;
  }

  save(){
    const value=JSON.stringify({version:1,unlocked:[...this.unlocked],completedHoles:[...this.completedHoles],bestDistance:this.bestDistance});
    if(value===this.saved)return;
    try{this.storage?.setItem(ACHIEVEMENT_STORAGE_KEY,value);this.saved=value;}catch{/* Progress stays available in memory. */}
  }

  get entries(){
    return ACHIEVEMENTS.map(achievement=>({...achievement,unlocked:this.unlocked.has(achievement.id),
      progress:achievement.distance?`${Math.min(achievement.distance,Math.floor(this.bestDistance))} / ${achievement.distance} m`
        :achievement.id==='all-holes'?`${this.completedHoles.size} / ${this.holeIds.size}`:''}));
  }
}
