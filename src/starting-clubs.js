import {STARTER_CLUB_IDS,cleanStarterClubSet,rollStarterClubSet,clubVariant} from './club-variants.js';
import {ballType,readBallType,rollBallType,equipBallType} from './ball-types.js';
export const STARTING_CLUBS_KEY='free-golf-starter-clubs-v2';
export const PRACTICE_VARIANTS_KEY='free-golf-practice-club-variants';

export class StartingClubs{
  constructor({required=true,storage=null,random=Math.random}={}){
    this.required=required;this.storage=storage;this.random=random;this.collected=false;this.variants=null;this.practiceVariants={};
    try{this.variants=cleanStarterClubSet(JSON.parse(storage?.getItem(STARTING_CLUBS_KEY)??'null'));this.collected=!!this.variants;}catch{}
    this.ballTypeId=readBallType(storage);equipBallType(this.ballTypeId);
    try{for(const [id,value] of Object.entries(JSON.parse(storage?.getItem(PRACTICE_VARIANTS_KEY)??'{}')??{}))if(clubVariant(id,value))this.practiceVariants[id]=value;}catch{}
  }
  get available(){return !this.required||this.collected;}
  get ball(){return ballType(this.ballTypeId);}
  has(id){return this.available&&(!this.required||STARTER_CLUB_IDS.includes(id));}
  get displayVariants(){return (this.required?this.variants:this.practiceVariants)??{};}
  variant(id){return clubVariant(id,this.displayVariants[id]);}
  selectVariant(id,value){
    if(this.required||!clubVariant(id,value))return false;
    this.practiceVariants[id]=value;
    try{this.storage?.setItem(PRACTICE_VARIANTS_KEY,JSON.stringify(this.practiceVariants));}catch{}
    return true;
  }
  save(){try{this.storage?.setItem(STARTING_CLUBS_KEY,JSON.stringify(this.variants));}catch{}}
  receive(conversation){
    if(this.available||!conversation.visited||conversation.active||conversation.index!==conversation.lines.length-1)return false;
    this.variants=rollStarterClubSet(this.random);this.collected=true;this.save();
    this.ballTypeId=rollBallType(this.random,this.ballTypeId);equipBallType(this.ballTypeId,this.storage);
    return true;
  }
  trade(conversation){
    if(!this.required||!this.collected||!conversation.visited||conversation.active||conversation.index!==conversation.lines.length-1)return false;
    return this.renew();
  }
  renew(){
    if(!this.required||!this.collected)return false;
    this.variants=rollStarterClubSet(this.random,this.variants);this.save();
    this.ballTypeId=rollBallType(this.random,this.ballTypeId);equipBallType(this.ballTypeId,this.storage);return true;
  }
}
