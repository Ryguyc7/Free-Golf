import './achievement-celebration.css';

export function createAchievementCelebration(){
  const banner=document.createElement('aside');
  banner.className='achievement-celebration';banner.hidden=true;
  banner.setAttribute('role','status');banner.setAttribute('aria-live','polite');banner.setAttribute('aria-atomic','true');
  const card=document.createElement('div');card.className='achievement-celebration-card';
  const badge=document.createElement('div');badge.className='achievement-celebration-badge';badge.setAttribute('aria-hidden','true');
  badge.innerHTML='<svg viewBox="0 0 64 64" fill="none"><path d="M20 12h24v13c0 11-5 17-12 17s-12-6-12-17V12Z" fill="currentColor"/><path d="M20 17H11v7c0 8 5 12 13 12m20-19h9v7c0 8-5 12-13 12M32 41v11m-12 3h24" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="m32 17 2.5 5 5.5.8-4 3.9.9 5.5-4.9-2.6-4.9 2.6.9-5.5-4-3.9 5.5-.8L32 17Z" fill="#83632b"/></svg>';
  const copy=document.createElement('div');copy.className='achievement-celebration-copy';
  const label=document.createElement('span');label.className='achievement-celebration-label';label.textContent='Achievement unlocked!';
  const title=document.createElement('strong');title.className='achievement-celebration-title';
  const description=document.createElement('span');description.className='achievement-celebration-description';
  copy.append(label,title,description);card.append(badge,copy);
  for(let i=0;i<14;i++){
    const spark=document.createElement('i');spark.className='achievement-celebration-spark';spark.setAttribute('aria-hidden','true');
    spark.style.setProperty('--x',`${5+(i*37)%92}%`);
    spark.style.setProperty('--drift',`${(i%2?1:-1)*(35+i*5)}px`);
    spark.style.setProperty('--delay',`${.24+(i%5)*.06}s`);
    spark.style.setProperty('--turn',`${(i%2?1:-1)*(90+i*31)}deg`);
    spark.style.setProperty('--spark-color',['#ffe19a','#f7bd59','#a6d86e','#fff3d0'][i%4]);
    card.append(spark);
  }
  banner.append(card);document.body.append(banner);
  const queue=[],pending=new Set();let showing=false,holdTimer,exitTimer;
  const next=()=>{
    const achievement=queue.shift();if(!achievement){showing=false;banner.hidden=true;return;}
    showing=true;title.textContent=achievement.name;description.textContent=achievement.description;
    banner.classList.remove('is-leaving');banner.hidden=false;banner.classList.add('is-visible');
    holdTimer=setTimeout(()=>{
      banner.classList.remove('is-visible');banner.classList.add('is-leaving');
      exitTimer=setTimeout(()=>{
        banner.hidden=true;banner.classList.remove('is-leaving');pending.delete(achievement.id);next();
      },450);
    },5000);
  };
  return {
    show(earned){
      for(const achievement of earned){
        if(!achievement?.id||pending.has(achievement.id))continue;
        pending.add(achievement.id);queue.push(achievement);
      }
      if(!showing)next();
    },
    dispose(){clearTimeout(holdTimer);clearTimeout(exitTimer);banner.remove();queue.length=0;pending.clear();},
  };
}
