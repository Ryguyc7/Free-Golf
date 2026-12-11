// Consent is independent of the popup so network events and keyboard clicks
// follow the same rules. Only an approved server reset version resets a room.
export class ResetConsent{
  constructor({client,onReset,onOpen=()=>{},onClose=()=>{},onChange=()=>{},onCancelled=()=>{}}){
    Object.assign(this,{client,onReset,onOpen,onClose,onChange,onCancelled});
    this.active=false;this.working=false;this.error='';this.mode='solo';this.voteId=null;this.destroyed=false;
    this.lastVersion=client?.state?.resetVersion??0;
    this.unsubscribe=client?.listen(event=>{if(event.type!=='update'&&event.type!=='voice')this.sync();});
  }
  show(mode){if(!this.active){this.active=true;this.onOpen();}this.mode=mode;this.onChange();}
  close(){if(!this.active)return;this.active=false;this.voteId=null;this.error='';this.onChange();this.onClose();}
  request(){if(this.active)return;this.error='';this.show(this.client?.playing?'multiplayer':'solo');this.sync();}
  sync(){
    if(this.destroyed)return;
    const room=this.client?.state;
    if(room&&(room.resetVersion??0)>this.lastVersion){
      this.lastVersion=room.resetVersion;this.voteId=null;this.working=true;this.show('resetting');
      Promise.resolve().then(()=>this.onReset({multiplayer:true,version:room.resetVersion})).then(()=>{if(!this.destroyed)this.close();},error=>{if(!this.destroyed){this.error=error.message;this.onChange();}}).finally(()=>{this.working=false;});
      return;
    }
    const vote=room?.resetVote,id=this.client?.auth?.playerId;
    if(vote&&vote.voters.includes(id)){
      this.voteId=vote.id;this.show('vote');return;
    }
    if(this.voteId){
      const outcome=room?.resetOutcome;
      this.close();this.onCancelled(outcome?.status==='expired'?'Reset request timed out. Nothing was reset.':'Reset declined. Nothing was reset.');
    }else if(this.active&&this.mode==='multiplayer'&&!this.client?.playing)this.close();
  }
  async respond(agree){
    if(this.destroyed||this.working)return;
    if(!agree&&this.mode!=='vote'){this.close();return;}
    if(this.mode==='solo'){
      this.working=true;this.onChange();
      try{await this.onReset({multiplayer:false});if(!this.destroyed)this.close();}
      catch(error){this.error=error.message;}
      finally{this.working=false;if(!this.destroyed)this.onChange();}return;
    }
    if(!this.client?.connected){
      if(!agree){this.close();return;}
      this.error='Reconnect before voting. The hole has not been reset.';this.onChange();return;
    }
    const vote=this.client.state?.resetVote;
    if(this.mode==='vote'&&!vote){this.sync();return;}
    if(agree&&vote?.yes.includes(this.client.auth.playerId))return;
    this.working=true;this.error='';this.onChange();
    try{
      await this.client.send(vote?{type:'reset-vote',voteId:vote.id,agree}:{type:'reset-request',holeIndex:this.client.state.holeIndex});
      if(!this.destroyed)this.sync();
    }catch(error){if(!this.destroyed)this.error=error.message;}
    finally{this.working=false;if(!this.destroyed)this.onChange();}
  }
  destroy(){this.destroyed=true;this.unsubscribe?.();}
}

export function createResetConfirmation(options){
  const dialog=document.createElement('dialog');dialog.className='reset-confirmation';
  dialog.setAttribute('aria-labelledby','reset-confirmation-title');dialog.setAttribute('aria-describedby','reset-confirmation-message');
  dialog.innerHTML='<div><small>BACK TO THE TEE</small><h2 id="reset-confirmation-title">Reset this hole?</h2><p id="reset-confirmation-message"></p><p class="reset-vote-status" role="status" aria-live="polite"></p><p class="reset-error" role="alert"></p><footer><button type="button" data-no>No, keep playing</button><button type="button" data-yes>Yes, reset</button></footer></div>';
  document.body.append(dialog);
  const message=dialog.querySelector('#reset-confirmation-message'),status=dialog.querySelector('.reset-vote-status'),error=dialog.querySelector('.reset-error');
  const yes=dialog.querySelector('[data-yes]'),no=dialog.querySelector('[data-no]');let model;
  model=new ResetConsent({...options,onChange:render});
  function render(){
    if(!model)return;
    if(!model.active){if(dialog.open)dialog.close();return;}
    const room=options.client?.state,vote=room?.resetVote,id=options.client?.auth?.playerId;
    const requester=room?.players.find(player=>player.id===vote?.requestedBy)?.name??'A golfer';
    const waiting=!!vote?.yes.includes(id),multiplayer=model.mode!=='solo';
    message.textContent=multiplayer?`${model.mode==='vote'?`${requester} wants to restart this hole. `:''}Everyone returns to the tee and this hole’s strokes are cleared. Every golfer must agree; a No cancels the reset.`:'Are you sure? You’ll return to the tee and clear your strokes for this hole. Earlier holes stay as they are.';
    status.textContent=model.mode==='resetting'?'Everyone agreed. Restarting the hole…':vote?`${vote.yes.length} / ${vote.voters.length} agreed${waiting?' · Waiting for the others…':''}. No answer within 30 seconds cancels.`:'';
    error.textContent=model.error;
    yes.textContent=waiting?'You agreed':multiplayer?'Yes, I agree':'Yes, reset';
    yes.disabled=model.working||waiting||(multiplayer&&!options.client?.connected);no.disabled=model.working;
    if(!dialog.open){dialog.showModal();no.focus({preventScroll:true});}
  }
  render();
  no.onclick=()=>model.respond(false);yes.onclick=()=>model.respond(true);
  dialog.addEventListener('cancel',event=>{event.preventDefault();model.respond(false);});
  dialog.addEventListener('keydown',event=>{event.stopPropagation();if(event.code==='KeyR')event.preventDefault();});
  return {get active(){return model.active;},open:()=>model.request(),destroy(){model.destroy();if(dialog.open)dialog.close();dialog.remove();}};
}
