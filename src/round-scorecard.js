export const relativeScore=value=>value===0?'E':value>0?`+${value}`:String(value);

export function scoreTone(strokes,par){
  if(!Number.isFinite(strokes))return 'unplayed';
  return strokes>par?'over':strokes<par?'under':'par';
}

export function latestScoreIndex(strokes,current){
  return Number.isFinite(strokes[current])?current:strokes.findLastIndex(Number.isFinite);
}

export class HeldScorecard {
  constructor(show,hide){this.show=show;this.hide=hide;this.held=false;}
  press(event){
    if(event.code!=='Tab')return false;
    event.preventDefault();
    if(!event.repeat&&!this.held){this.held=true;this.show();}
    return true;
  }
  release(event){
    if(event&&event.code!=='Tab'||!this.held)return false;
    event?.preventDefault();this.held=false;this.hide();return true;
  }
}

export function holeScoreLabel(strokes,par){
  if(strokes===1)return 'Hole in one!';
  const difference=strokes-par;
  return ({'-4':'Condor','-3':'Albatross','-2':'Eagle','-1':'Birdie',0:'Par',1:'Bogey',2:'Double bogey',3:'Triple bogey'})[difference]??`${relativeScore(difference)} on the hole`;
}
