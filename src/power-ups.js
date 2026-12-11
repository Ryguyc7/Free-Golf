export const POWER_UPS=Object.freeze({
  beer:{id:'beer',name:'Beer',duration:60,color:'#bd9150',benefit:'30% more shot power',drawback:'You stumble and veer off course. Aim and swings react a little late.',power:1.3,aimSway:.055,aimDelay:.11,bodyStagger:.28,walkWeave:.65},
  cigar:{id:'cigar',name:'Cigar',duration:65,color:'#a37855',benefit:'Straighter, steadier shots',drawback:'Your swing moves 22% slower.',accuracy:.4,swingRate:.78},
  cigarette:{id:'cigarette',name:'Cigarette',duration:35,color:'#d9caa8',benefit:'A short burst of steadier shots',drawback:'7% less shot power.',accuracy:.6,power:.93},
  mushroom:{id:'mushroom',name:'Mushroom',duration:50,color:'#b76f62',benefit:'Moonshots: higher, floatier flights',drawback:'Strong red/cyan double vision makes distance harder to judge. Putting stays grounded.',loftBoost:10,flightGravityScale:.6,distortion:1},
  weed:{id:'weed',name:'Weed',duration:60,color:'#7e9661',benefit:'Slower, more forgiving swing control',drawback:'20% less shot power.',accuracy:.55,swingRate:.70,power:.8},
  coffee:{id:'coffee',name:'Coffee',duration:45,color:'#b08b6c',benefit:'50% faster movement and 20% faster swings',drawback:'Jittery aim.',moveRate:1.5,swingRate:1.2,aimSway:.014},
});
export const POWER_UP_IDS=Object.keys(POWER_UPS);
export const POWER_UP_KEY='free-golf-power-up-v1';
export const NEUTRAL_POWER=Object.freeze({power:1,accuracy:1,swingRate:1,moveRate:1,aimSway:0,aimDelay:0,bodyStagger:0,walkWeave:0,loftBoost:0,flightGravityScale:1,distortion:0});

export class PowerUpSlot{
  constructor({storage=null,random=Math.random}={}){
    this.storage=storage;this.random=random;this.id=null;this.used=false;this.remaining=0;
    try{
      const saved=JSON.parse(storage?.getItem(POWER_UP_KEY)??'null');
      if(POWER_UP_IDS.includes(saved?.id)){
        this.id=saved.id;this.used=saved.used===true;
        this.remaining=this.used?Math.max(0,Math.min(this.item.duration,Number(saved.remaining)||0)):0;
        if(this.used&&!this.remaining)this.clear();
      }
    }catch{}
  }
  get item(){return POWER_UPS[this.id]??null;}
  get active(){return !!this.item&&this.used&&this.remaining>0;}
  get elapsed(){return this.active?this.item.duration-this.remaining:0;}
  get modifiers(){return this.active?{...NEUTRAL_POWER,...this.item}:NEUTRAL_POWER;}
  save(){try{this.storage?.setItem(POWER_UP_KEY,JSON.stringify({id:this.id,used:this.used,remaining:this.remaining}));}catch{}}
  clear(){this.id=null;this.used=false;this.remaining=0;this.save();}
  pick(id){
    if(!POWER_UP_IDS.includes(id)||this.active)return false;
    this.id=id;this.used=false;this.remaining=0;this.save();return true;
  }
  giveRandom({replace=false}={}){
    if(this.item&&!replace)return false;
    const choices=replace?POWER_UP_IDS.filter(id=>id!==this.id):POWER_UP_IDS;
    if(replace)this.clear();
    return this.pick(choices[Math.min(choices.length-1,Math.max(0,Math.floor(this.random()*choices.length)))]);
  }
  activate(){if(!this.item||this.used)return false;this.used=true;this.remaining=this.item.duration;this.save();return true;}
  step(dt,{advance=true}={}){
    if(!this.active||!advance||!Number.isFinite(dt)||dt<=0)return false;
    const second=Math.ceil(this.remaining);this.remaining=Math.max(0,this.remaining-dt);
    if(!this.remaining){this.clear();return true;}
    if(Math.ceil(this.remaining)!==second)this.save();return false;
  }
}

const rotate=(vector,angle)=>({...vector,x:vector.x*Math.cos(angle)-vector.z*Math.sin(angle),z:vector.x*Math.sin(angle)+vector.z*Math.cos(angle)});
export function powerUpAim(slot,face,path){
  const effects=slot.modifiers;
  let adjusted={...path};
  const faceAngle=Math.atan2(face.z,face.x),pathAngle=Math.atan2(path.z,path.x);
  const mismatch=Math.atan2(Math.sin(faceAngle-pathAngle),Math.cos(faceAngle-pathAngle));
  adjusted=rotate(adjusted,mismatch*(1-effects.accuracy));
  const sway=effects.aimSway*(Math.sin(slot.elapsed*1.9)+.45*Math.sin(slot.elapsed*4.13));
  return {face:rotate(face,sway),path:rotate(adjusted,sway)};
}
