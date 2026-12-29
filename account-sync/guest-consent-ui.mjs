// Installed Account settings consent flow. No automatic device-library
// read on sign-in/mount; no copy before explicit reviewed selection + consent.
// Use existing settings styling and textContent for all saved deck names.
const same=(a,b)=>!!a&&!!b&&a.subject===b.subject&&a.generation===b.generation;
const states=Object.freeze({
  queued:'Saved on this device; waiting to sync',
  'already-queued':'Already queued for sync',
  'copied-awaiting-read':'Copy accepted; checking account library',
  'already-copied':'Already in your account',
  deleted:'Previously deleted; use recovery instead',
  conflict:'Conflict; review your account copy',
  unavailable:'Could not queue; device copy retained'
});
const reviewReasons=Object.freeze({
  'unresolved-import':'unresolved imported cards',
  changed:'saved deck changed during review',
  printing:'exact card printing could not be verified',
  size:'saved deck exceeds the complete transfer limit',
  'saved-data':'saved deck data needs compatibility review',
  unverified:'could not verify saved deck'
});
export function mountGuestConsent({window,account,adoption,source,activate}){
  const doc=window.document;
  let mounted=null,observer,disposed=false;
  function clear(){
    if(mounted){mounted.panel.remove();mounted=null;}
    adoption.cancel();
  }
  function mount(){
    if(disposed)return;
    const target=doc.querySelector('#installed-account-settings[data-settings-mode="account"]');
    const scope=account.syncScope();
    if(!target||!scope){
      if(mounted)clear();
      return;
    }
    if(mounted?.target===target&&same(mounted.scope,scope)&&mounted.panel.isConnected)return;
    clear();
    const panel=doc.createElement('section');panel.className='settings-account-value';
    panel.setAttribute('data-account-deck-copy','');
    const title=doc.createElement('b');title.textContent='Copy saved device decks';
    const info=doc.createElement('p');info.className='settings-note';
    info.textContent='Choose the device decks that belong to you. Copies are private; the originals stay on this device.';
    const status=doc.createElement('p');status.className='settings-account-status';status.setAttribute('role','status');
    const body=doc.createElement('div');
    const button=(label,primary=false)=>{const b=doc.createElement('button');b.type='button';b.className='btn ec-action'+(primary?' ec-action--primary':'');b.textContent=label;return b;};
    const open=button('Review device decks');panel.append(title,info,open,body,status);target.append(panel);
    mounted={target,scope,panel};
    const current=()=>!disposed&&mounted?.panel===panel&&panel.isConnected&&same(scope,account.syncScope());
    let step=0;
    const active=id=>current()&&step===id;
    const tell=value=>{if(current())status.textContent=value;};
    function reset(){
      ++step;adoption.cancel();body.replaceChildren();open.disabled=false;open.hidden=false;open.style.removeProperty('display');tell('');
    }
    function cancelButton(){
      const cancel=button('Cancel');cancel.addEventListener('click',()=>{if(current())reset();});return cancel;
    }
    open.addEventListener('click',async()=>{
      if(!current()||open.disabled)return;
      const id=++step;open.disabled=true;tell('Reading saved device decks…');
      try{
        const list=await source.list();
        if(!active(id))return;
        if(!Array.isArray(list))throw Error('Invalid device list');
        if(!list.length){tell('No saved device decks to copy.');open.disabled=false;return;}
        // Shared button display styles may override the HTML hidden default.
        // Keep the entry action out of the selection/consent screen.
        open.hidden=true;open.style.display='none';tell('');
        let selectionStep=id;
        const fields=doc.createElement('fieldset'),legend=doc.createElement('legend');
        legend.textContent='Select decks to review';fields.append(legend);
        const boxes=[];
        for(const entry of list){
          const label=doc.createElement('label');label.className='ec-switch-row';
          const copy=doc.createElement('span');copy.textContent=entry.name+(entry.kind==='sample'?' (sample)':'');
          const box=doc.createElement('input');box.type='checkbox';box.value=entry.id;box.setAttribute('aria-label',entry.name);
          label.append(copy,box);fields.append(label);boxes.push(box);
        }
        if(activate){
          const all=button('Select all');all.addEventListener('click',()=>{if(active(selectionStep)){boxes.forEach(b=>b.checked=true);review.disabled=false;}});fields.append(all);
        }
        const review=button('Review selected decks',true);review.disabled=true;
        fields.addEventListener('change',()=>{review.disabled=!boxes.some(box=>box.checked);});
        body.replaceChildren(fields,review,cancelButton());
        review.addEventListener('click',async()=>{
          if(!active(selectionStep)||review.disabled)return;
          const selected=boxes.filter(b=>b.checked).map(b=>b.value);
          if(!selected.length)return;
          const reviewing=++step;review.disabled=true;boxes.forEach(b=>b.disabled=true);
          tell('Checking exact cards and saved deck data…');
          try{
            const plan=await adoption.prepare(selected);
            if(!active(reviewing))return;
            if(!Array.isArray(plan.decks)||plan.decks.length!==selected.length||!plan.decks.every(d=>selected.includes(d.sourceId)))throw Error('Invalid copy review');
            const results=doc.createElement('ul');
            for(const row of plan.decks){const li=doc.createElement('li');li.textContent=row.name+' · '+row.cards+(row.cards===1?' card':' cards');results.append(li);}
            const consent=doc.createElement('label');consent.className='ec-switch-row';
            const wording=doc.createElement('span');wording.textContent='These decks belong to me. Copy them privately to this signed-in account.';
            const checked=doc.createElement('input');checked.type='checkbox';checked.setAttribute('aria-label',wording.textContent);
            consent.append(wording,checked);
            const enable=!!activate&&source.completeSelection(selected);
            const confirm=button(enable?'Copy all and enable sync':'Copy privately',true);confirm.disabled=true;
            checked.addEventListener('change',()=>{confirm.disabled=!checked.checked;});
            body.replaceChildren(results,consent,confirm,cancelButton());tell('Review the exact selection before copying.');
            confirm.addEventListener('click',async()=>{
              if(!active(reviewing)||confirm.disabled||!checked.checked)return;
              const copying=++step;confirm.disabled=true;checked.disabled=true;
              // The irreversible local enqueue may already be underway. No
              // dismiss-as-cancel claim while it is in progress.
              const cancel=body.querySelector('button:last-child');if(cancel)cancel.disabled=true;
              tell('Saving private copies…');
              try{
                const response=await adoption.confirm({confirmationId:plan.confirmationId,choice:'copy-privately',...(enable?{activate:true}:{})});
                if(!active(copying))return;
                if(enable&&response.verified===true){
                  tell('Cloud copies verified. Opening your synchronized account library…');
                  if(await activate({selected,results:response.results})===true)return;
                  if(!active(copying))return;
                }
                const list=doc.createElement('ul');
                for(const deck of plan.decks){
                  const li=doc.createElement('li');const row=response.results.find(r=>r.sourceId===deck.sourceId);
                  li.textContent=deck.name+' — '+(states[row?.state]??'Could not confirm; device copy retained');list.append(li);
                }
                const done=button('Done');done.addEventListener('click',()=>{if(current())reset();});
                body.replaceChildren(list,done);tell(enable?'Automatic sync is not active yet. Original device decks are retained; review again when connected.':'Your original device decks have not changed.');
              }catch{if(active(copying)){reset();tell('Could not confirm the copies. Review again; device decks remain unchanged.');}}
            });
          }catch(error){
            if(!active(reviewing))return;
            const failures=Array.isArray(error?.deckFailures)?error.deckFailures.filter(row=>
              selected.includes(row?.sourceId)&&Object.hasOwn(reviewReasons,row?.reason)):[];
            if(!failures.length){reset();tell('Could not verify selected decks. Review again; no device decks were changed.');return;}
            // Keep every previously selected checkbox; the owner, not the
            // verifier, decides which decks to retry or leave on the device.
            adoption.cancel();selectionStep=++step;
            boxes.forEach(box=>box.disabled=false);review.disabled=false;
            const names=new Map(list.map(row=>[row.id,row.name]));
            const detail=failures.map(row=>names.get(row.sourceId)+' — '+reviewReasons[row.reason]).join('; ');
            const extra=Number.isSafeInteger(error.unchecked)&&error.unchecked>0?' '+error.unchecked+' more deck(s) not checked.':'';
            tell('Could not verify: '+detail+'.'+extra+' No device decks were changed. Change your selection or try again.');
          }
        });
      }catch{if(active(id)){reset();tell('Could not read saved device decks. No device decks were changed.');}}
    });
  }
  observer=new window.MutationObserver(mount);observer.observe(doc.body,{childList:true,subtree:true});
  const refresh=()=>mount();
  // Same-tab logout and other-tab session changes synchronously remove the
  // reviewed data. The model fences in-flight operations independently.
  for(const event of ['evercraft:account-changed','evercraft:account-session-cleared','storage','pageshow'])window.addEventListener(event,refresh);
  mount();
  return ()=>{disposed=true;observer.disconnect();for(const event of ['evercraft:account-changed','evercraft:account-session-cleared','storage','pageshow'])window.removeEventListener(event,refresh);clear();};
}

