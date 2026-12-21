// Dark, original EverCraft component. The host owns the approved route,
// account lifecycle, catalog/card-art resolver, deck import and share link.
// Do not mount or import this in the live shell before backend admission.
export function mountCommunityDecks({enabled=false,root,client,currentContext,accountEvents,cardName,renderArtwork,copyPublicDeck,sharePublication,signIn,strategies=[]}={}){
  if(enabled!==true)return null;
  if(!root?.ownerDocument||!client||typeof currentContext!=='function')throw TypeError('Missing admitted community UI ports');
  const doc=root.ownerDocument;
  let disposed=false,epoch=0,controller=null,filters={query:'',sort:'newest'};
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
  const active=run=>!disposed&&!run.signal.aborted&&run.epoch===epoch&&run.context===contextKey(currentContext());
  let panel=null,status=null;
  function frame(label){panel=el('section',{class:'ec-community', 'aria-label':label});status=el('p',{class:'ec-community-status',role:'status','aria-live':'polite'});panel.append(status);root.replaceChildren(panel);return panel;}
  function notice(text){if(status)status.textContent=text;}
  function unavailable(e){if(e?.status===401)return 'Sign in to continue.';if(e?.status===409)return 'This deck has changed. Review the current saved version before trying again.';if(e?.status===429)return 'Please wait a moment and try again.';if(e?.status===404)return 'This deck is no longer available.';if(e?.code==='incomplete_deck')return 'The saved deck must contain 100 cards before publishing.';return 'Community decks are unavailable right now. Please try again.';}
  async function action(run,b,fn,onSuccess){if(!active(run))return;b.disabled=true;notice('');
    try{const result=await fn();if(!active(run))return;if(onSuccess)await onSuccess(result);}
    catch(e){if(active(run))notice(unavailable(e));}
    finally{if(active(run))b.disabled=false;}
  }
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
  function feedItem(deck){
    const art=artwork(deck);
    const title=button(deck.title,()=>void openDetail(deck.id),{class:'ec-community-title'});
    return el('article',{class:'ec-community-deck'},[art,el('div',{class:'ec-community-copy'},[title,p(metadata(deck),'ec-community-meta')])]);
  }
  async function openFeed(){
    if(disposed)return;const run=begin(),box=frame('Community decks');
    box.prepend(heading('Community decks'));
    const query=el('input',{type:'search',placeholder:'Search decks or commanders','aria-label':'Search community decks',value:filters.query??''});
    const form=el('form',{class:'ec-community-search'},[query,el('button',{type:'submit',class:'ec-community-action',text:'Search'})]);
    form.addEventListener('submit',e=>{e.preventDefault();filters={...filters,query:query.value.trim()};void openFeed();});
    const controls=el('div',{class:'ec-community-controls'},[
      select('Sort',[['newest','Newest'],['top','Most liked']],filters.sort,v=>{filters={...filters,sort:v};void openFeed();}),
      select('Bracket',[['','All brackets'],...Array.from({length:5},(_,i)=>[String(i+1),'Bracket '+(i+1)])],filters.bracket??'',v=>{const {bracket,...rest}=filters;filters=v?{...rest,bracket:Number(v)}:rest;void openFeed();}),
      select('Color',[['','All colors'],['C','Colorless'],['W','White'],['U','Blue'],['B','Black'],['R','Red'],['G','Green']],filters.colors?filters.colors[0]??'C':'',v=>{const {colors,...rest}=filters;filters=v?{...rest,colors:v==='C'?[]:[v]}:rest;void openFeed();})
    ]);
    if(strategies.length)controls.append(select('Strategy',[['','All strategies'],...strategies.map(s=>[s.id,s.label])],filters.strategy??'',v=>{const {strategy,...rest}=filters;filters=v?{...rest,strategy:v}:rest;void openFeed();}));
    box.append(form,controls);
    const list=el('div',{class:'ec-community-list','aria-label':'Published decks'});box.append(list);
    const seen=new Set();let cursor=null,busy=false;
    async function load(next){
      if(!active(run)||busy)return;busy=true;notice('Loading decks…');more.disabled=true;
      try{const data=await client.feed({...filters,...next?{cursor:next}:{}},{signal:run.signal});if(!active(run))return;
        for(const d of data.items)if(!seen.has(d.id)){seen.add(d.id);list.append(feedItem(d));}
        cursor=data.next;more.hidden=!cursor;notice(seen.size?'':'No published decks match these filters.');
      }catch(e){if(active(run))notice(unavailable(e));}
      finally{if(active(run)){busy=false;more.disabled=false;}}
    }
    const more=button('Load more',()=>void load(cursor));more.hidden=true;box.append(more);
    if(!member())box.append(signInAction('Sign in to publish or discuss decks'));
    await load(null);
  }
  function cardRow(c){
    let name='Printing unavailable';
    if(typeof cardName==='function'){try{const found=cardName(c.printingId,c.oracleId);if(typeof found==='string'&&found.trim())name=found;}catch{}}
    return el('li',{class:'ec-community-card'},[el('span',{text:String(c.quantity)+' × '+name}),el('small',{text:c.finish==='nonfoil'?'':c.finish})]);
  }
  async function openDetail(id){
    if(disposed)return;const run=begin();
    const box=frame('Published deck');box.prepend(button('Back to community decks',()=>void openFeed()));
    notice('Loading deck…');
    let deck;
    try{deck=await client.detail(id,{signal:run.signal});if(!active(run))return;}
    catch(e){if(active(run))notice(unavailable(e));return;}
    notice('');
    box.append(artwork(deck),heading(deck.title),p(metadata(deck),'ec-community-meta'));
    if(deck.description)box.append(p(deck.description));
    const buttons=el('div',{class:'ec-community-controls'});
    for(const kind of ['like','save']){
      const on=kind==='like'?deck.viewer?.liked:deck.viewer?.saved,label=kind==='like'?(on?'Unlike':'Like'):(on?'Unsave':'Save');
      if(member()&&typeof on==='boolean'){const b=button(label,()=>void action(run,b,()=>client.react({publicationId:id,kind,enabled:!on},{signal:run.signal}),()=>openDetail(id)),{'aria-pressed':String(on)});buttons.append(b);}
    }
    for(const [label,fn] of [['Copy deck',copyPublicDeck],['Share deck',sharePublication]]){
      if(typeof fn==='function'){const b=button(label,()=>void action(run,b,()=>fn(deck,{signal:run.signal})));buttons.append(b);}
    }
    if(!member())buttons.append(signInAction('Sign in to like, save or comment'));
    if(member())buttons.append(button('Report deck',()=>showReport(run,id,null,box)));
    box.append(buttons,heading('Commander',3),el('ul',{class:'ec-community-cards'},deck.commanders.map(cardRow)),heading('Decklist',3),el('ul',{class:'ec-community-cards'},deck.cards.map(cardRow)));
    const discussion=el('section',{class:'ec-community-discussion','aria-label':'Deck discussion'});box.append(discussion);await showComments(run,id,discussion,null,'top',deck.creator.id);
  }
  function showReport(run,id,commentId,container){
    if(!active(run)||!member())return;
    const form=el('form',{class:'ec-community-form','aria-label':'Report content'}),reason=el('select',{'aria-label':'Reason'}),details=el('textarea',{placeholder:'Additional information (optional)','aria-label':'Report details',maxlength:1000});
    for(const [v,label] of [['spam','Spam'],['harassment','Harassment'],['inappropriate','Inappropriate content'],['other','Other']])reason.append(el('option',{value:v,text:label}));
    const submit=el('button',{type:'submit',class:'ec-community-action',text:'Submit report'});form.append(heading('Report',3),reason,details,submit,button('Cancel',()=>form.remove()));
    form.addEventListener('submit',e=>{e.preventDefault();void action(run,submit,()=>client.report({publicationId:id,requestId:crypto.randomUUID(),reason:reason.value,details:details.value,...commentId?{commentId}:{}},{signal:run.signal}),()=>{form.remove();notice('Report submitted.');});});
    container.querySelector('[aria-label="Report content"]')?.remove();container.append(form);reason.focus();
  }
  function composer(run,id,parentId,onSuccess){
    const label=parentId?'Reply':'Comment',form=el('form',{class:'ec-community-form','aria-label':label});
    const body=el('textarea',{placeholder:parentId?'Write a reply':'Join the discussion','aria-label':label,maxlength:2000,required:''});
    const send=el('button',{type:'submit',class:'ec-community-action',text:parentId?'Post reply':'Post comment'});form.append(body,send);
    let pending=null;
    form.addEventListener('submit',e=>{e.preventDefault();const value=body.value.trim();if(!value)return;
      if(!pending||pending.text!==value)pending={publicationId:id,requestId:crypto.randomUUID(),text:value,...parentId?{parentId}:{}};
      void action(run,send,()=>client.comment(pending,{signal:run.signal}),()=>{pending=null;body.value='';return onSuccess();});
    });return form;
  }
  async function showComments(run,id,container,parentId=null,sort='top',ownerId=null){
    if(!active(run))return;
    const list=el('div',{class:'ec-community-thread'}),seen=new Set();
    container.replaceChildren();
    if(parentId===null)container.append(heading('Discussion',3),select('Comment sort',[['top','Top comments'],['newest','Newest']],sort,v=>void showComments(run,id,container,null,v,ownerId)));
    const reload=()=>showComments(run,id,container,parentId,sort,ownerId);
    if(member())container.append(composer(run,id,parentId,reload));
    container.append(list);
    let cursor=null,busy=false;
    async function load(next){
      if(!active(run)||busy||!container.isConnected)return;busy=true;more.disabled=true;
      try{const data=await client.comments(id,{sort,...parentId?{parentId}:{},...next?{cursor:next}:{}},{signal:run.signal});if(!active(run)||!list.isConnected)return;
        for(const c of data.items){if(seen.has(c.id))continue;seen.add(c.id);
          const row=el('article',{class:'ec-community-comment'},[el('strong',{text:c.creator.name+(c.isCreator?' · Creator':'')}),el('small',{text:new Date(c.createdAt).toLocaleDateString()}),p(c.text)]);
          const actions=el('div',{class:'ec-community-controls'});row.append(actions);
          if(member()&&typeof c.liked==='boolean'){const b=button((c.liked?'Unlike':'Like')+(c.likeCount!=null?' ('+c.likeCount+')':''),()=>void action(run,b,()=>client.react({publicationId:id,kind:'comment-like',commentId:c.id,enabled:!c.liked},{signal:run.signal}),reload),{'aria-pressed':String(c.liked)});actions.append(b);}
          if(member()){
            actions.append(button('Report',()=>showReport(run,id,c.id,row)));
            const subject=currentContext()?.subject,own=subject===c.creator.id;
            if(own)actions.append(button('Edit',()=>{
              row.querySelector('[aria-label="Edit comment"]')?.remove();
              const edit=el('form',{class:'ec-community-form','aria-label':'Edit comment'}),text=el('textarea',{'aria-label':'Edited comment',maxlength:2000,required:''});text.value=c.text;
              const save=el('button',{type:'submit',class:'ec-community-action',text:'Save changes'});let pending=null;
              edit.append(text,save,button('Cancel',()=>edit.remove()));row.append(edit);text.focus();
              edit.addEventListener('submit',e=>{e.preventDefault();const value=text.value.trim();if(!value)return;if(!pending||pending.text!==value)pending={publicationId:id,commentId:c.id,requestId:crypto.randomUUID(),text:value};
                void action(run,save,()=>client.editComment(pending,{signal:run.signal}),reload);});
            }));
            if(own||subject===ownerId)actions.append(button('Remove',()=>{
              row.querySelector('[aria-label="Confirm comment removal"]')?.remove();
              const confirmation=el('section',{class:'ec-community-form','aria-label':'Confirm comment removal'},[p('Remove this comment and hide its replies?')]);
              let requestId=crypto.randomUUID();const remove=button('Remove comment',()=>void action(run,remove,()=>client.deleteComment({publicationId:id,commentId:c.id,requestId},{signal:run.signal}),reload));
              confirmation.append(remove,button('Cancel',()=>confirmation.remove()));row.append(confirmation);
            }));
          }
          if(parentId===null&&(member()||c.replyCount>0)){
            const thread=el('section',{class:'ec-community-replies','aria-label':'Replies'});thread.hidden=true;row.append(thread);
            const toggle=button(c.replyCount?String(c.replyCount)+' replies':'Reply',()=>{thread.hidden=!thread.hidden;toggle.setAttribute('aria-expanded',String(!thread.hidden));if(!thread.hidden)void showComments(run,id,thread,c.id,sort,ownerId);},{'aria-expanded':'false'});actions.append(toggle);
          }
          list.append(row);
        }
        if(!seen.size)list.replaceChildren(p(parentId?'No replies yet.':'No comments yet.','ec-community-meta'));
        cursor=data.next;more.hidden=!cursor;
      }catch(e){if(active(run)&&list.isConnected)notice(unavailable(e));}
      finally{if(active(run)){busy=false;more.disabled=false;}}
    }
    const more=button('Load more comments',()=>void load(cursor));more.hidden=true;container.append(more);await load(null);
  }
  async function openPublication({deckId,title}){
    if(disposed)return;const run=begin();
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
  const onAccountChange=()=>{if(disposed)return;controller?.abort();epoch++;root.replaceChildren();void openFeed();};
  accountEvents?.addEventListener?.('evercraft:account-changed',onAccountChange);
  void openFeed();
  return Object.freeze({openFeed,openDetail,openPublication,dispose(){disposed=true;controller?.abort();accountEvents?.removeEventListener?.('evercraft:account-changed',onAccountChange);root.replaceChildren();}});
}
