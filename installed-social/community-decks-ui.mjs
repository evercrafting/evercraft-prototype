// Dark, original EverCraft component. The host owns the approved route,
// account lifecycle, catalog/card-art resolver, deck import and share link.
// Do not mount or import this in the live shell before backend admission.
import {bindSocialSearchClear} from './installed-ui/search-clear.mjs';
import {createCommunityPageWindow,createCommunityMutation} from "./community-decks-state.mjs";
export function mountCommunityDecks({enabled=false,root,client,currentContext,accountEvents,cardName,resolveCard,renderArtwork,copyPublicDeck,sharePublication,signIn,strategies=[],bindProgressiveBrowse,scrollport,initialPublicationId,returnToCaller,returnLabel="Back",admission,signal:hostSignal}={}){
  if(enabled!==true)return null;
  if(!root?.ownerDocument||!client||typeof currentContext!=='function')throw TypeError('Missing admitted community UI ports');
  const doc=root.ownerDocument;
  const direct=initialPublicationId!==undefined;
  const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
  if(direct&&(!uuid.test(initialPublicationId||'')||typeof returnToCaller!=='function'||typeof admission!=='function'))
    throw TypeError('Direct publication requires the admitted caller and return port');
  // A direct entry borrows the caller's lifetime and exact admitted account
  // scope. It never starts an independent community feed or adopts a new scope.
  function directScope(){
    try{
      const a=admission?.(),s=currentContext();
      if(a?.status!=='admitted'||!uuid.test(a.generation||'')||!s||!Number.isSafeInteger(s.generation)||s.generation<0||
        !(s.state==='guest'&&s.subject===null||s.state==='member'&&uuid.test(s.subject||'')))return null;
      return JSON.stringify([a.generation,a.policyVersion??null,s.state,s.subject,s.generation]);
    }catch{return null;}
  }
  const entryScope=direct?directScope():null;
  if(hostSignal?.aborted||(direct&&!entryScope))return null;
  let disposed=false,epoch=0,controller=null,filters={query:'',sort:'newest'},feedReturn=null,directAccessLost=false;
  const el=(tag,attrs={},children=[])=>{
    const n=doc.createElement(tag);
    for(const [k,v] of Object.entries(attrs)){if(k==='class')n.className=v;else if(k==='text')n.textContent=v;else if(k==='type')n.type=v;else if(k==='value')n.value=v;else n.setAttribute(k,String(v));}
    for(const c of children)if(c!=null)n.append(c);
    return n;
  };
  const button=(label,fn,extra={})=>{const b=el('button',{type:'button',class:'ec-community-action',text:label,...extra});b.addEventListener('click',fn);return b;};
  const p=(text,cls='')=>el('p',{class:cls,text});
  const heading=(text,level=2)=>el('h'+level,{text});
  const contextKey=s=>s&&typeof s==='object'?s.state+':'+s.generation+':'+(s.subject??''):'unknown';
  const member=()=>currentContext()?.state==='member';
  const begin=()=>{controller?.abort();controller=new AbortController();return {epoch:++epoch,signal:controller.signal,context:contextKey(currentContext())};};
  function active(run){
    if(disposed||run.signal.aborted||run.epoch!==epoch)return false;
    if(direct&&directScope()!==entryScope){closeDirect('scope-changed');return false;}
    return run.context===contextKey(currentContext());
  }
  function dispose(){
    if(disposed)return;
    disposed=true;epoch++;feedReturn=null;controller?.abort();
    accountEvents?.removeEventListener?.('evercraft:account-changed',onAccountChange);
    hostSignal?.removeEventListener('abort',dispose);
    root.replaceChildren();
  }
  function closeDirect(reason){
    if(disposed)return;
    // Clear the selected publication, replies and draft values before the host
    // can restore focus or mount anything else. Dispose alone never navigates.
    dispose();
    returnToCaller({publicationId:initialPublicationId,reason});
  }
  const back=()=>direct?closeDirect(directAccessLost?'access-lost':'back'):void openFeed({restore:true});
  const backLabel=direct?returnLabel:'Back to community decks';
  let panel=null,status=null;
  function frame(label){panel=el('section',{class:'ec-community', 'aria-label':label});status=el('p',{class:'ec-community-status',role:'status','aria-live':'polite'});panel.append(status);root.replaceChildren(panel);return panel;}
  function notice(text){if(status)status.textContent=text;}
  function unavailable(e){if(e?.code==='retry_previous')return 'Retry the original submission before changing it.';if(e?.status===401)return 'Sign in to continue.';if(e?.status===409)return 'This deck has changed. Review the current saved version before trying again.';if(e?.status===429)return 'Please wait a moment and try again.';if(e?.status===404)return 'This deck is no longer available.';if(e?.code==='incomplete_deck')return 'The saved deck must contain 100 cards before publishing.';return 'Community decks are unavailable right now. Please try again.';}
  async function action(run,b,fn,onSuccess){if(!active(run)||b.disabled||!b.isConnected)return;b.disabled=true;b.setAttribute('aria-busy','true');notice('');
    try{const result=await fn();if(!active(run))return;if(onSuccess)await onSuccess(result);}
    catch(e){if(active(run))failure(run,e);}
    finally{if(active(run)&&b.isConnected){b.disabled=false;b.removeAttribute('aria-busy');}}
  }
  // Access may be withdrawn during any request; never leave an already mounted
  // publication/discussion visible following an authorization rejection.
  function failure(run,error){
    if(!active(run))return;
    const revoked=[401,403,404].includes(error?.status);
    if(revoked){
      if(direct)directAccessLost=true;
      const message=unavailable(error);
      begin();const box=frame('Community unavailable');
      box.append(button(backLabel,()=>direct?closeDirect('access-lost'):void openFeed()));
      notice(message);feedReturn=null;
    }else notice(unavailable(error));
  }
  function scrollElement(){return scrollport||doc.scrollingElement;}
  function signInAction(label='Sign in'){
    return typeof signIn==='function'?button(label,()=>signIn()):p('Sign in to use this feature.');
  }
  function select(label,options,selected,change){
    const input=el('select',{'aria-label':label});
    for(const [value,name] of options){const o=el('option',{value,text:name});input.append(o);}
    input.value=String(selected??'');input.addEventListener('change',()=>change(input.value));return el('label',{class:'ec-community-field'},[el('span',{text:label}),input]);
  }
  function artwork(deck){
    const box=el('div',{class:'ec-community-art'});
    if(typeof renderArtwork==='function'){
      // Pass only approved exact printing IDs from the public projection;
      // the existing art resolver owns credit, fallback and provider checks.
      try{renderArtwork(box,deck.commanders.map(c=>({printingId:c.printingId,oracleId:c.oracleId,finish:c.finish})));}catch{}
    }
    return box;
  }
  function metadata(deck){
    const list=[deck.creator.name,deck.colorIdentity.length?deck.colorIdentity.join(' · '):'Colorless'];
    if(deck.analysis?.bracket!=null)list.push('Bracket '+deck.analysis.bracket);
    if(deck.counts)list.push(deck.counts.likes+' likes',deck.counts.comments+' comments');
    return list.join('  ·  ');
  }
  function feedItem(deck,open){
    const art=artwork(deck);
    const title=button(deck.title,()=>open(deck.id,title),{class:'ec-community-title'});
    return el('article',{class:'ec-community-deck','data-publication':deck.id},[art,el('div',{class:'ec-community-copy'},[title,p(metadata(deck),'ec-community-meta')])]);
  }
  async function openFeed({restore=false}={}){
    if(disposed||direct)return;
    const previous=restore&&feedReturn?.context===contextKey(currentContext())?feedReturn:null;
    feedReturn=null;
    const run=begin(),box=frame('Community decks');box.prepend(heading('Community decks'));
    const query=el('input',{type:'search',placeholder:'Search decks or commanders','aria-label':'Search community decks',value:filters.query??''});
    const searchHost=el('div',{class:'social-search-clear-field'},[query]);
    const form=el('form',{class:'ec-community-search'},[searchHost,el('button',{type:'submit',class:'ec-community-action',text:'Search'})]);
    bindSocialSearchClear(query,searchHost,{signal:run.signal,active:()=>active(run),onClear:()=>{filters={...filters,query:''};void reset();}});
    form.addEventListener('submit',e=>{e.preventDefault();filters={...filters,query:query.value.trim()};query.blur();void reset();});
    const controls=el('div',{class:'ec-community-controls'},[
      select('Sort',[['newest','Newest'],['top','Most liked']],filters.sort,v=>{filters={...filters,sort:v};void reset();}),
      select('Bracket',[['','All brackets'],...Array.from({length:5},(_,i)=>[String(i+1),'Bracket '+(i+1)])],filters.bracket??'',v=>{const {bracket,...rest}=filters;filters=v?{...rest,bracket:Number(v)}:rest;void reset();}),
      select('Color',[['','All colors'],['C','Colorless'],['W','White'],['U','Blue'],['B','Black'],['R','Red'],['G','Green']],filters.colors?filters.colors[0]??'C':'',v=>{const {colors,...rest}=filters;filters=v?{...rest,colors:v==='C'?[]:[v]}:rest;void reset();})
    ]);
    if(strategies.length)controls.append(select('Strategy',[['','All strategies'],...strategies.map(s=>[s.id,s.label])],filters.strategy??'',v=>{const {strategy,...rest}=filters;filters=v?{...rest,strategy:v}:rest;void reset();}));
    box.append(form,controls);
    const list=el('div',{class:'ec-community-list','aria-label':'Published decks'});box.append(list);
    const footer=el('div',{class:'ec-community-page-footer'});box.append(footer);
    if(!member())box.append(signInAction('Sign in to publish or discuss decks'));
    let window=createCommunityPageWindow(),reader=null,round=0,busy=false,tail=null,restoring=!!previous;
    const onAbort=()=>reader?.abort();run.signal.addEventListener('abort',onAbort,{once:true});
    const shared=typeof bindProgressiveBrowse==='function'&&scrollport;
    let stopBrowse;
    if(shared)stopBrowse=bindProgressiveBrowse(box,scrollElement(),(selected,manual)=>{
      if(selected===tail&&(manual||!restoring))void load(window.hasPage?window.next:null,round,manual);
    });
    run.signal.addEventListener('abort',()=>{if(typeof stopBrowse==='function')stopBrowse();else stopBrowse?.dispose?.();},{once:true});
    function showTail(kind){
      tail=el('div',{'data-browse-tail':'',class:'browse-progressive ec-community-page-tail'});
      if(kind==='error'||kind==='manual')tail.setAttribute('data-browse-manual','');
      const more=el('button',{type:'button',class:'ec-community-action browse-continue',text:kind==='error'?'Retry decks':'Load more'});
      if(!shared)more.addEventListener('click',()=>void load(window.hasPage?window.next:null,round,true));
      tail.append(more);footer.replaceChildren(tail);
    }
    function open(id,title){
      if(!active(run))return;
      feedReturn={context:run.context,id,pages:Math.min(window.pages,8),offset:title.getBoundingClientRect().top,scroll:scrollElement()?.scrollTop||0};
      void openDetail(id);
    }
    async function load(cursor,version,manual=false){
      if(!active(run)||version!==round||busy||(window.hasPage&&!cursor))return false;
      busy=true;const signal=reader.signal;
      if(tail){tail.setAttribute('data-browse-loading','');tail.querySelector('button')?.setAttribute('disabled','');}
      list.setAttribute('aria-busy','true');notice(window.size?'Loading more decks…':'Loading decks…');
      try{
        const data=await client.feed({...filters,...cursor?{cursor}:{}},{signal});
        if(!active(run)||version!==round||signal.aborted)return false;
        const added=window.append(cursor,data);for(const deck of added)list.append(feedItem(deck,open));
        if(window.next)showTail(added.length?'more':'manual');else {tail=null;footer.replaceChildren();}
        notice(window.size?'':'No published decks match these filters.');return true;
      }catch(e){
        if(!active(run)||version!==round||signal.aborted)return false;
        if([401,403,404].includes(e?.status)){failure(run,e);return false;}
        notice(unavailable(e));showTail('error');return false;
      }finally{if(active(run)&&version===round){busy=false;list.setAttribute('aria-busy','false');}}
    }
    async function reset(){
      reader?.abort();reader=new AbortController();const version=++round;busy=false;
      window=createCommunityPageWindow();tail=null;list.replaceChildren();footer.replaceChildren();
      return load(null,version);
    }
    const ok=await reset();
    if(!ok||!previous||!active(run)){restoring=false;return;}
    // Return to the previous publication without displaying cached results.
    // Re-read only the bounded prior depth under the current admitted scope.
    const version=round;
    for(let page=1;page<previous.pages&&window.next&&active(run)&&version===round;page++){
      if(!await load(window.next,version))break;
    }
    restoring=false;
    if(!active(run)||version!==round)return;
    if(window.next&&tail&&!tail.hasAttribute('data-browse-manual'))showTail('more');
    const target=[...list.children].find(row=>row.dataset.publication===previous.id)?.querySelector('button');
    const scroll=scrollElement();
    if(target&&scroll){scroll.scrollTop+=target.getBoundingClientRect().top-previous.offset;target.focus({preventScroll:true});}
    else if(scroll)scroll.scrollTop=Math.min(previous.scroll,Math.max(0,scroll.scrollHeight-scroll.clientHeight));
  }
  function cardRow(c){
    let name='Printing unavailable';
    if(typeof cardName==='function'){try{const found=cardName(c.printingId,c.oracleId);if(typeof found==='string'&&found.trim())name=found;}catch{}}
    return el('li',{class:'ec-community-card'},[el('span',{text:String(c.quantity)+' × '+name}),el('small',{text:c.finish==='nonfoil'?'':c.finish})]);
  }
  // Public card names are resolved by the caller's reviewed exact-print port;
  // never guess a printing or show stale names after the detail is retired.
  function directRoster(run,rows){
    const list=el('ul',{class:'ec-community-cards'});
    const pending=[];
    for(const card of rows){
      let name;try{name=cardName?.(card.printingId,card.oracleId);}catch{}
      const row=cardRow(card),label=row.firstElementChild;
      if(!name&&typeof resolveCard==='function'){
        label.textContent=card.quantity+' × Checking printing…';pending.push({card,label});
      }
      list.append(row);
    }
    return {list,async resolve(){
      // Limit simultaneous exact-print lookups; do not prefetch an unopened
      // mainboard or update disconnected rows after navigation/scope changes.
      let cursor=0;
      await Promise.all(Array.from({length:Math.min(4,pending.length)},async()=>{
        while(cursor<pending.length&&active(run)&&list.isConnected){
          const {card,label}=pending[cursor++];let name;
          try{name=(await resolveCard(card.printingId,card.oracleId))?.name;}catch{}
          if(active(run)&&label.isConnected)label.textContent=card.quantity+' × '+(typeof name==='string'&&name.trim()?name:'Printing unavailable');
        }
      }));
    }};
  }
  async function openDetail(id){
    if(disposed||(direct&&id!==initialPublicationId))return;
    if(direct&&directScope()!==entryScope){closeDirect('scope-changed');return;}
    const run=begin();
    const box=frame('Published deck');if(scrollElement())scrollElement().scrollTop=0;box.prepend(button(backLabel,back));
    notice('Loading deck…');
    let deck;
    try{deck=await client.detail(id,{signal:run.signal});if(!active(run))return;}
    catch(e){if(active(run)){failure(run,e);if(active(run))box.append(button('Retry deck',()=>void openDetail(id)));}return;}
    notice('');
    const summary=p(metadata(deck),'ec-community-meta');
    box.append(artwork(deck),heading(deck.title),summary);
    if(deck.description)box.append(p(deck.description));
    const buttons=el('div',{class:'ec-community-controls'});
    for(const kind of ['like','save']){
      let on=kind==='like'?deck.viewer?.liked:deck.viewer?.saved;
      const label=()=>kind==='like'?(on?'Unlike':'Like'):(on?'Unsave':'Save');
      if(member()&&typeof on==='boolean'){
        const b=button(label(),()=>void action(run,b,()=>client.react({publicationId:id,kind,enabled:!on},{signal:run.signal}),receipt=>{
          on=receipt.enabled;b.textContent=label();b.setAttribute('aria-pressed',String(on));
          // Re-read the public count; the set-state receipt alone is not a count.
          if(kind==='like'){return client.detail(id,{signal:run.signal}).then(current=>{
            if(active(run)&&current.revision===deck.revision)summary.textContent=metadata(current);
          }).catch(e=>{if(active(run)&&[401,403,404].includes(e?.status))failure(run,e);});}
        }),{'aria-pressed':String(on)});buttons.append(b);
      }
    }
    for(const [label,fn] of [['Copy deck',copyPublicDeck],['Share deck',sharePublication]]){
      if(typeof fn==='function'){const b=button(label,()=>void action(run,b,()=>fn(deck,{signal:run.signal})));buttons.append(b);}
    }
    if(!member())buttons.append(signInAction('Sign in to like, save or comment'));
    if(member())buttons.append(button('Report deck',()=>showReport(run,id,null,box)));
    const discussion=el('section',{class:'ec-community-discussion','aria-label':'Deck discussion'});
    if(direct){
      const commanders=directRoster(run,deck.commanders),mainboard=directRoster(run,deck.cards);
      // A discussion is the requested destination. Do not put up to 99
      // printing rows ahead of its composer or fetch all names before entry.
      const roster=el('details',{class:'ec-community-public-roster'},[el('summary',{text:'Decklist ('+deck.cards.reduce((n,c)=>n+c.quantity,0)+' cards)'}),mainboard.list]);
      let loaded=false;roster.addEventListener('toggle',()=>{if(roster.open&&!loaded&&active(run)){loaded=true;void mainboard.resolve();}});
      box.append(buttons,heading('Commander',3),commanders.list,discussion,roster);void commanders.resolve();
    }else{
      box.append(buttons,heading('Commander',3),el('ul',{class:'ec-community-cards'},deck.commanders.map(cardRow)),heading('Decklist',3),el('ul',{class:'ec-community-cards'},deck.cards.map(cardRow)),discussion);
    }
    await showComments(run,id,discussion,null,'top',deck.creator.id);
  }
  function showReport(run,id,commentId,container){
    if(!active(run)||!member())return;
    const already=container.querySelector('[aria-label="Report content"]');if(already){already.querySelector('select').focus();return;}
    const form=el('form',{class:'ec-community-form','aria-label':'Report content'}),reason=el('select',{'aria-label':'Reason'}),details=el('textarea',{placeholder:'Additional information (optional)','aria-label':'Report details',maxlength:1000});
    for(const [v,label] of [['spam','Spam'],['harassment','Harassment'],['inappropriate','Inappropriate content'],['other','Other']])reason.append(el('option',{value:v,text:label}));
    const submit=el('button',{type:'submit',class:'ec-community-action',text:'Submit report'});const mutation=createCommunityMutation();
    form.append(heading('Report',3),reason,details,submit,button('Cancel',()=>{if(!mutation.busy)form.remove();}));
    form.addEventListener('submit',e=>{e.preventDefault();if(submit.disabled)return;void action(run,submit,()=>mutation.send({publicationId:id,reason:reason.value,details:details.value,...commentId?{commentId}:{}},params=>client.report(params,{signal:run.signal})),()=>{form.remove();notice('Report submitted.');});});
    container.querySelector('[aria-label="Report content"]')?.remove();container.append(form);reason.focus();
  }
  function composer(run,id,parentId,onSuccess){
    const label=parentId?'Reply':'Comment',form=el('form',{class:'ec-community-form','aria-label':label});
    const body=el('textarea',{placeholder:parentId?'Write a reply':'Join the discussion','aria-label':label,maxlength:2000,required:''});
    const send=el('button',{type:'submit',class:'ec-community-action',text:parentId?'Post reply':'Post comment'});form.append(body,send);
    const mutation=createCommunityMutation();
    form.addEventListener('submit',e=>{e.preventDefault();const value=body.value.trim();if(!value||send.disabled)return;
      body.readOnly=true;
      void action(run,send,()=>mutation.send({publicationId:id,text:value,...parentId?{parentId}:{}},params=>client.comment(params,{signal:run.signal})),receipt=>{
        body.value='';return onSuccess(receipt.commentId);
      }).finally(()=>{if(active(run))body.readOnly=false;});
    });return form;
  }
  async function showComments(run,id,container,parentId=null,sort='top',ownerId=null,drafts=new Map(),onParentChange=()=>{}){
    if(!active(run)||!container.isConnected)return;
    const list=el('div',{class:'ec-community-thread','aria-live':'off'}),records=new Map();
    const localStatus=el('p',{class:'ec-community-status',role:'status','aria-live':'polite'});
    const more=button('Load more comments',()=>void resume());more.hidden=true;
    let selection,window=createCommunityPageWindow(),reader,round=0,busy=false,retry=null;
    const still=version=>active(run)&&container.isConnected&&version===round&&!reader?.signal.aborted;
    const draftKey=parentId??'root';
    container.replaceChildren();
    if(parentId===null){
      selection=select('Comment sort',[['top','Top comments'],['newest','Newest']],sort,v=>{sort=v;void refresh(1);});
      container.append(heading('Discussion',3),selection);
    }
    if(member()){
      const form=composer(run,id,parentId,async commentId=>{
        drafts.delete(draftKey);
        // A newly confirmed post belongs in the current thread. If Top does
        // not surface it, move explicitly to the authoritative newest view.
        const result=await refresh(Math.max(1,Math.min(window.pages,8)));
        if(result&&active(run)&&container.isConnected&&!records.has(commentId)&&sort!=='newest'){
          sort='newest';if(selection)selection.querySelector('select').value=sort;
          await refresh(1);
        }
        if(active(run)&&container.isConnected)onParentChange();
      });
      const body=form.querySelector('textarea');body.value=drafts.get(draftKey)||'';
      body.addEventListener('input',()=>{if(body.value)drafts.set(draftKey,body.value);else drafts.delete(draftKey);});
      container.append(form);
    }
    container.append(localStatus,list,more);
    run.signal.addEventListener('abort',()=>reader?.abort(),{once:true});
    const params=cursor=>({sort,...parentId?{parentId}:{},...cursor?{cursor}:{}});
    function makeRecord(c){
      const author=el('strong'),date=el('small'),content=p(''),actions=el('div',{class:'ec-community-controls'});
      const row=el('article',{class:'ec-community-comment','data-comment-id':c.id},[author,date,content,actions]);
      const record={row,value:c,update};
      let like,toggle;
      const likeLabel=()=>{const v=record.value;return (v.liked?'Unlike':'Like')+(v.likeCount!=null?' ('+v.likeCount+')':'');};
      if(member()&&typeof c.liked==='boolean'){
        like=button(likeLabel(),()=>void action(run,like,()=>client.react({publicationId:id,kind:'comment-like',commentId:c.id,enabled:!record.value.liked},{signal:run.signal}),async receipt=>{
          // Only the server's confirmed set-state changes the control.
          record.value={...record.value,liked:receipt.enabled,likeCount:undefined};update(record.value);
          await refresh(Math.max(1,Math.min(window.pages,8)));
        }),{'aria-pressed':String(c.liked)});actions.append(like);
      }
      if(member()){
        actions.append(button('Report',()=>showReport(run,id,c.id,row)));
        const subject=currentContext()?.subject,own=subject===c.creator.id;
        if(own){
          const editAction=button('Edit',()=>{
            const existing=row.querySelector('[aria-label="Edit comment"]');if(existing){existing.querySelector('textarea').focus();return;}
            const edit=el('form',{class:'ec-community-form','aria-label':'Edit comment'}),text=el('textarea',{'aria-label':'Edited comment',maxlength:2000,required:''});text.value=record.value.text;
            const save=el('button',{type:'submit',class:'ec-community-action',text:'Save changes'}),mutation=createCommunityMutation();
            edit.append(text,save,button('Cancel',()=>{if(!mutation.busy)edit.remove();}));row.append(edit);text.focus();
            edit.addEventListener('submit',e=>{e.preventDefault();const value=text.value.trim();if(!value||save.disabled)return;
              text.readOnly=true;
              void action(run,save,()=>mutation.send({publicationId:id,commentId:c.id,text:value},p=>client.editComment(p,{signal:run.signal})),async()=>{
                edit.remove();editAction.focus({preventScroll:true});await refresh(Math.max(1,Math.min(window.pages,8)));
              }).finally(()=>{if(active(run))text.readOnly=false;});
            });
          });actions.append(editAction);
        }
        if(own||subject===ownerId)actions.append(button('Remove',()=>{
          if(row.querySelector('[aria-label="Confirm comment removal"]'))return;
          const confirmation=el('section',{class:'ec-community-form','aria-label':'Confirm comment removal'},[p('Remove this comment and hide its replies?')]);
          const mutation=createCommunityMutation(),remove=button('Remove comment',()=>void action(run,remove,()=>mutation.send({publicationId:id,commentId:c.id},p=>client.deleteComment(p,{signal:run.signal})),async()=>{
            row.remove();records.delete(c.id);drafts.delete(c.id);await refresh(Math.max(1,Math.min(window.pages,8)));
            if(active(run)&&container.isConnected)onParentChange();
          }));
          confirmation.append(remove,button('Cancel',()=>{if(!mutation.busy)confirmation.remove();}));row.append(confirmation);
        }));
      }
      if(parentId===null&&(member()||c.replyCount>0)){
        const thread=el('section',{class:'ec-community-replies','aria-label':'Replies'});thread.hidden=true;row.append(thread);
        let opened=null;
        toggle=button('Reply',()=>{
          thread.hidden=!thread.hidden;toggle.setAttribute('aria-expanded',String(!thread.hidden));
          if(!thread.hidden){
            if(!opened)opened=showComments(run,id,thread,c.id,sort,ownerId,drafts,()=>void refresh(Math.max(1,Math.min(window.pages,8))));
            else void opened.then(handle=>{if(active(run)&&thread.isConnected&&!thread.hidden)void handle?.refresh();});
          }
        },{'aria-expanded':'false'});actions.append(toggle);
      }
      function update(value){
        record.value=value;author.textContent=value.creator.name+(value.isCreator?' · Creator':'');
        date.textContent=new Date(value.createdAt).toLocaleDateString();content.textContent=value.text;
        if(like){like.textContent=likeLabel();like.setAttribute('aria-pressed',String(value.liked));like.hidden=typeof value.liked!=='boolean';}
        if(toggle)toggle.textContent=value.replyCount?String(value.replyCount)+(value.replyCount===1?' reply':' replies'):'Reply';
      }
      update(c);return record;
    }
    function paint(items){
      const wanted=new Set(items.map(c=>c.id));
      if(!items.length){records.clear();list.replaceChildren(p(parentId?'No replies yet.':'No comments yet.','ec-community-meta'));return;}
      for(const child of [...list.children])if(!child.dataset.commentId||!wanted.has(child.dataset.commentId))child.remove();
      for(const key of records.keys())if(!wanted.has(key))records.delete(key);
      for(const [index,c] of items.entries()){
        let record=records.get(c.id);
        if(record&&(record.value.creator.id!==c.creator.id||record.value.isCreator!==c.isCreator)){
          record.row.remove();records.delete(c.id);record=null;
        }
        if(!record){record=makeRecord(c);records.set(c.id,record);}else record.update(c);
        const position=list.children[index]||null;if(record.row!==position)list.insertBefore(record.row,position);
      }
    }
    function statusText(text){localStatus.textContent=text;}
    function tail(error=false){
      more.hidden=!error&&!window.next;more.disabled=false;
      more.textContent=error?'Retry comments':'Load more comments';
    }
    function handleError(error,version,retryFn){
      if(!still(version))return;
      if([401,403,404].includes(error?.status)){failure(run,error);return;}
      retry=retryFn;statusText(unavailable(error));tail(true);
    }
    async function refresh(depth=1){
      reader?.abort();reader=new AbortController();const signal=reader.signal,version=++round;
      const candidate=createCommunityPageWindow();busy=true;retry=null;more.disabled=true;list.setAttribute('aria-busy','true');statusText('Loading discussion…');
      try{
        for(let i=0;i<depth;i++){
          const cursor=candidate.hasPage?candidate.next:null;
          if(candidate.hasPage&&!cursor)break;
          const data=await client.comments(id,params(cursor),{signal});
          if(!still(version))return false;
          candidate.append(cursor,data);
        }
        window=candidate;if(!still(version))return false;
        paint(window.items());statusText('');tail();return true;
      }catch(e){handleError(e,version,()=>refresh(depth));return false;}
      finally{if(still(version)){busy=false;list.setAttribute('aria-busy','false');}}
    }
    async function append(){
      if(!active(run)||!container.isConnected||busy||!window.next)return;
      const version=round,cursor=window.next;busy=true;more.disabled=true;list.setAttribute('aria-busy','true');statusText('Loading more comments…');
      try{
        const data=await client.comments(id,params(cursor),{signal:reader.signal});
        if(!still(version))return;
        window.append(cursor,data);paint(window.items());statusText('');retry=null;tail();
      }catch(e){handleError(e,version,append);}
      finally{if(still(version)){busy=false;list.setAttribute('aria-busy','false');}}
    }
    function resume(){if(!busy)return retry?retry():append();}
    await refresh();
    return {refresh:()=>refresh(Math.max(1,Math.min(window.pages,8)))};
  }
  async function openPublication({deckId,title}){
    if(disposed||direct)return;const run=begin();
    const box=frame('Publish selected deck');box.prepend(heading('Publish deck'));
    box.append(button('Back to community decks',()=>void openFeed()));
    if(!member()){box.append(signInAction());return;}
    notice('Checking saved deck…');let selection;
    try{selection=await client.preparePublication(deckId,{signal:run.signal});if(!active(run))return;}
    catch(e){if(active(run))notice(unavailable(e));return;}notice('');
    box.append(heading(typeof title==='string'?title:'Selected deck',3),p('Publishing shares the selected saved decklist, commander, title, public description and your public creator name. Private notes and unpublished edits stay private.'));
    const description=el('textarea',{'aria-label':'Public description',placeholder:'Public description (optional)',maxlength:4000});
    const consent=el('input',{type:'checkbox'}),label=el('label',{class:'ec-community-confirm'},[consent,el('span',{text:'Publish this exact saved version publicly.'})]);
    const form=el('form',{class:'ec-community-form'},[description,label]);
    const submit=el('button',{type:'submit',class:'ec-community-action',text:selection.active?'Publish updated version':'Publish deck',disabled:''});
    consent.addEventListener('change',()=>{submit.disabled=!consent.checked;});form.append(submit);
    form.addEventListener('submit',e=>{e.preventDefault();if(!consent.checked)return;void action(run,submit,()=>client.confirmPublication(selection,{confirmed:true,description:description.value,signal:run.signal}),result=>openDetail(result.publicationId)).finally(()=>{if(active(run))submit.disabled=!consent.checked;});});
    box.append(form);
    if(selection.active){
      const withdraw=button('Withdraw public deck',()=>{const confirm=el('section',{class:'ec-community-form','aria-label':'Confirm withdrawal'},[p('Remove this deck from public discovery? Your private saved deck will remain.')]);const yes=button('Withdraw',()=>void action(run,yes,()=>client.confirmWithdrawal(selection,{confirmed:true,signal:run.signal}),()=>openFeed()));
        confirm.append(yes,button('Cancel',()=>confirm.remove()));box.querySelector('[aria-label="Confirm withdrawal"]')?.remove();box.append(confirm);});
      box.append(withdraw);
    }
  }
  const onAccountChange=()=>{
    if(disposed)return;
    if(direct){if(directScope()!==entryScope)closeDirect('scope-changed');return;}
    controller?.abort();epoch++;feedReturn=null;root.replaceChildren();void openFeed();
  };
  accountEvents?.addEventListener?.('evercraft:account-changed',onAccountChange);
  hostSignal?.addEventListener('abort',dispose,{once:true});
  // Admission invalidation is invoked by the existing capability owner (no
  // polling or second authentication path). A refreshed identical receipt
  // keeps the discussion mounted; a different receipt closes it.
  const invalidate=()=>{if(direct&&!disposed&&directScope()!==entryScope)closeDirect('scope-changed');};
  if(direct)void openDetail(initialPublicationId);else void openFeed();
  return Object.freeze({openFeed,openDetail,openPublication,invalidate,dispose});
}
