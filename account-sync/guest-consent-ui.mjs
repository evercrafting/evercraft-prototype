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
  'publication-count':'publication requires exactly 100 cards including the commander(s)',
  sample:'sample decks are not publishable',
  changed:'saved deck changed during review',
  printing:'exact card printing could not be verified',
  size:'saved deck exceeds the complete transfer limit',
  'saved-data':'saved deck data needs compatibility review',
  unverified:'could not verify saved deck'
});
const publicationFailureReasons=Object.freeze({
  profile_not_public:'profile must be public',
  incomplete_deck:'deck is incomplete or does not meet Commander publication requirements',
  invalid_card:'a card or exact printing failed verification',
  stale_publication:'saved revision changed; review the current version',
  stale_or_unsupported:'current deck or policy could not be verified',
  not_found:'verified account deck not found',
  not_allowed:'publication not permitted',
  try_again_later:'service busy; try again later',
  sign_in_required:'verified account session required',
  unavailable:'publication could not be verified'
});
export function mountGuestConsent({window,account,adoption,source,activate,publication}){
  const doc=window.document;
  let mounted=null,observer,disposed=false;
  function clear(){
    if(mounted){mounted.panel.remove();mounted=null;}
    adoption.cancel();
    publication?.cancel();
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
    const open=button('Review device decks');
    const preparePublic=publication?button('Prepare device decklists for publishing',true):null;
    const publishOpen=publication?button('Review copied decks for publishing'):null;
    panel.append(title,info);if(preparePublic)panel.append(preparePublic);panel.append(open);if(publishOpen)panel.append(publishOpen);
    panel.append(body,status);target.append(panel);
    mounted={target,scope,panel};
    const current=()=>!disposed&&mounted?.panel===panel&&panel.isConnected&&same(scope,account.syncScope());
    let step=0;
    const active=id=>current()&&step===id;
    const tell=value=>{if(current())status.textContent=value;};
    const entryButtons=[open,...(preparePublic?[preparePublic,publishOpen]:[])];
    const entryVisible=visible=>entryButtons.forEach(b=>{b.hidden=!visible;b.disabled=!visible;if(visible)b.style.removeProperty('display');else b.style.display='none';});
    function reset(){
      ++step;adoption.cancel();publication?.cancel();body.replaceChildren();entryVisible(true);tell('');
    }
    function cancelButton(){
      const cancel=button('Cancel');cancel.addEventListener('click',()=>{if(current())reset();});return cancel;
    }
    async function openSelection(purpose){
      const publishing=purpose==='publication';
      if(!current()||(publishing?preparePublic?.disabled:open.disabled))return;
      const id=++step;entryButtons.forEach(b=>b.disabled=true);tell('Reading saved device decks…');
      try{
        const all=await source.list();
        const list=publishing&&Array.isArray(all)?all.filter(entry=>entry.kind!=='sample'&&entry.kind!=='showcase'):all;
        if(!active(id))return;
        if(!Array.isArray(list))throw Error('Invalid device list');
        if(!list.length){tell('No saved device decks to copy.');entryVisible(true);return;}
        // Shared button display styles may override the HTML hidden default.
        // Keep the entry action out of the selection/consent screen.
        entryVisible(false);tell('');
        let selectionStep=id;
        const fields=doc.createElement('fieldset'),legend=doc.createElement('legend');
        legend.textContent=publishing?'Select device decklists to publish':'Select decks to review';fields.append(legend);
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
        const review=button(publishing?'Review selected decklists':'Review selected decks',true);review.disabled=true;
        fields.addEventListener('change',()=>{review.disabled=!boxes.some(box=>box.checked);});
        body.replaceChildren(fields,review,cancelButton());
        review.addEventListener('click',async()=>{
          if(!active(selectionStep)||review.disabled)return;
          const selected=boxes.filter(b=>b.checked).map(b=>b.value);
          if(!selected.length)return;
          const reviewing=++step;review.disabled=true;boxes.forEach(b=>b.disabled=true);
          const selectAll=fields.querySelector('button');if(selectAll)selectAll.disabled=true;
          fields.setAttribute('aria-busy','true');
          tell('Checking exact cards and saved deck data…');
          // A review has made no durable writes. If the catalogue or account
          // library stops responding, invalidate it and restore the exact
          // selection; late completions cannot expose a confirmation.
          let watchdog;
          const restoreSelection=message=>{
            if(!active(reviewing))return;
            adoption.cancel();selectionStep=++step;
            boxes.forEach(box=>box.disabled=false);review.disabled=false;
            if(selectAll)selectAll.disabled=false;
            fields.removeAttribute('aria-busy');tell(message);
          };
          const arm=()=>{
            clearTimeout(watchdog);
            watchdog=setTimeout(()=>restoreSelection('Verification stopped responding. Try reviewing the same selection again. No device decks were changed.'),35000);
          };
          arm();
          try{
            const plan=await adoption.prepare(selected,{purpose,onProgress:({index,total})=>{
              if(!active(reviewing)||!Number.isSafeInteger(index)||total!==selected.length||index<1||index>total)return;
              tell('Checking exact cards and saved deck data… Deck '+index+' of '+total+'.');arm();
            }});
            if(!active(reviewing))return;
            if(!Array.isArray(plan.decks)||plan.decks.length!==selected.length||!plan.decks.every(d=>selected.includes(d.sourceId)))throw Error('Invalid copy review');
            const results=doc.createElement('ul');
            for(const row of plan.decks){const li=doc.createElement('li');li.textContent=row.name+' · '+row.cards+(row.cards===1?' card':' cards');results.append(li);}
            const consent=doc.createElement('label');consent.className='ec-switch-row';
            const wording=doc.createElement('span');wording.textContent=publishing?'These decks belong to me. Copy their current cards and exact printings privately for publishing. Original decks, notes and history remain on this device.':'These decks belong to me. Copy them privately to this signed-in account.';
            const checked=doc.createElement('input');checked.type='checkbox';checked.setAttribute('aria-label',wording.textContent);
            consent.append(wording,checked);
            const enable=!publishing&&!!activate&&source.completeSelection(selected);
            const confirm=button(publishing?'Copy decklists privately':enable?'Copy all and enable sync':'Copy privately',true);confirm.disabled=true;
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
                const response=await adoption.confirm({confirmationId:plan.confirmationId,choice:publishing?'copy-decklist-privately':'copy-privately',...(enable?{activate:true}:{})});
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
                const next=publishOpen?button('Review copied decks for publishing'):null;
                next?.addEventListener('click',()=>{if(current()){reset();void publicReview();}});
                body.replaceChildren(list,...next?[next]:[],done);tell(enable?'Automatic sync is not active yet. Original device decks are retained; review again when connected.':'Your original device decks have not changed.');
              }catch{if(active(copying)){reset();tell('Could not confirm the copies. Review again; device decks remain unchanged.');}}
            });
          }catch(error){
            if(!active(reviewing))return;
            const failures=Array.isArray(error?.deckFailures)?error.deckFailures.filter(row=>
              selected.includes(row?.sourceId)&&Object.hasOwn(reviewReasons,row?.reason)):[];
            if(!failures.length){restoreSelection('Could not verify selected decks. Review again; no device decks were changed.');return;}
            // Keep every previously selected checkbox; the owner, not the
            // verifier, decides which decks to retry or leave on the device.
            const names=new Map(list.map(row=>[row.id,row.name]));
            const detail=failures.map(row=>names.get(row.sourceId)+' — '+reviewReasons[row.reason]).join('; ');
            const extra=Number.isSafeInteger(error.unchecked)&&error.unchecked>0?' '+error.unchecked+' more deck(s) not checked.':'';
            restoreSelection('Could not verify: '+detail+'.'+extra+' No device decks were changed. '+(!publishing&&preparePublic?'For publishing without device history, cancel and use Prepare device decklists for publishing.':'Change your selection or try again.'));
          }finally{clearTimeout(watchdog);}
        });
      }catch{if(active(id)){reset();tell('Could not read saved device decks. No device decks were changed.');}}
    }
    open.addEventListener('click',()=>void openSelection('backup'));
    preparePublic?.addEventListener('click',()=>void openSelection('publication'));
    async function publicReview(){
      if(!current()||!publication||publishOpen.disabled)return;
      const id=++step;entryVisible(false);tell('Checking synced 100-card copies…');
      try{
        const plan=await publication.review();
        if(!active(id))return;
        if(!plan.decks.length){reset();tell('No verified 100-card copies are ready to publish yet. Pending copies must finish syncing first.');return;}
        const fields=doc.createElement('fieldset'),legend=doc.createElement('legend');
        legend.textContent='Select copied decks to make public';fields.append(legend);
        const note=doc.createElement('p');note.className='settings-note';
        note.textContent='Your selected decklists and username will appear in Commander Discovery. Original device decks and private notes stay unchanged.';
        const boxes=plan.decks.map(deck=>{
          const label=doc.createElement('label');label.className='ec-switch-row';
          const copy=doc.createElement('span');copy.textContent=deck.name+' · 100 cards';
          const checkbox=doc.createElement('input');checkbox.type='checkbox';checkbox.value=deck.id;checkbox.setAttribute('aria-label',deck.name);
          label.append(copy,checkbox);fields.append(label);return checkbox;
        });
        const publish=button('Publish selected decks',true);publish.disabled=true;
        const selectAll=button('Select all');selectAll.addEventListener('click',()=>{if(active(id)){boxes.forEach(box=>box.checked=true);publish.disabled=false;}});
        fields.append(selectAll);fields.addEventListener('change',()=>{publish.disabled=!boxes.some(box=>box.checked);});
        body.replaceChildren(note,fields,publish,cancelButton());tell('');
        publish.addEventListener('click',async()=>{
          if(!active(id)||publish.disabled)return;
          const selected=boxes.filter(box=>box.checked).map(box=>box.value);
          if(!selected.length)return;
          const publishing=++step;for(const control of body.querySelectorAll('button,input'))control.disabled=true;
          tell('Publishing selected verified copies…');
          try{
            const failures=new Map(),names=new Map(plan.decks.filter(deck=>selected.includes(deck.id)).map(deck=>[deck.id,deck.name]));
            const result=await publication.confirm({handle:plan.handle,selected,confirmed:true,onFailure:({id,code})=>{
              if(active(publishing)&&names.has(id))failures.set(id,Object.hasOwn(publicationFailureReasons,code)?publicationFailureReasons[code]:publicationFailureReasons.unavailable);
            }});
            if(!active(publishing))return;
            const link=doc.createElement('a');link.className='btn ec-action ec-action--primary';link.href='#/cards/commanders';link.textContent='View Commander Discovery';
            const done=button('Done');done.addEventListener('click',()=>{if(current())reset();});
            const message=result.published+' published · '+result.already+' already public'+(result.failed?' · '+result.failed+' could not be verified':'');
            body.replaceChildren(...((result.published||result.already)?[link]:[]),done);
            const detail=[...failures].map(([id,reason])=>names.get(id)+' — '+reason).join('; ');
            tell(message+(result.profilePrivate?'. Set your profile to public before publishing more.':result.stopped?'. Review again to resume.':'.')+(detail?' '+detail+'.':''));
          }catch{if(active(publishing)){reset();tell('Publishing could not be verified. Review again; device decks remain unchanged.');}}
        });
      }catch{if(active(id)){reset();tell('Could not verify the synced copies for publishing. Try again when connected.');}}
    }
    publishOpen?.addEventListener('click',()=>void publicReview());
  }
  observer=new window.MutationObserver(mount);observer.observe(doc.body,{childList:true,subtree:true});
  const refresh=()=>mount();
  // Same-tab logout and other-tab session changes synchronously remove the
  // reviewed data. The model fences in-flight operations independently.
  for(const event of ['evercraft:account-changed','evercraft:account-session-cleared','storage','pageshow'])window.addEventListener(event,refresh);
  mount();
  return ()=>{disposed=true;observer.disconnect();for(const event of ['evercraft:account-changed','evercraft:account-session-cleared','storage','pageshow'])window.removeEventListener(event,refresh);clear();};
}

