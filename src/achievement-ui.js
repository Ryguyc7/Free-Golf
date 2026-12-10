import './achievement-ui.css';

export function createAchievementPanel(achievements){
  const panel=document.getElementById('achievements'),list=document.getElementById('achievement-list');
  const render=()=>{
    const entries=achievements.entries;
    document.getElementById('achievement-count').textContent=`${entries.filter(entry=>entry.unlocked).length} / ${entries.length}`;
    list.replaceChildren(...entries.map(entry=>{
      const item=document.createElement('li');item.classList.toggle('earned',entry.unlocked);
      const name=document.createElement('strong');name.textContent=`${entry.unlocked?'✓':'○'} ${entry.name}`;
      const description=document.createElement('span');description.textContent=entry.description;
      item.append(name,description);
      if(entry.progress&&!entry.unlocked){const progress=document.createElement('small');progress.textContent=entry.progress;item.append(progress);}
      return item;
    }));
  };
  panel.addEventListener('toggle',()=>{if(panel.open)render();});
  render();return {render};
}
