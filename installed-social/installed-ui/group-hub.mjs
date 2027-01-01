import {bindSocialSearchClear} from './search-clear.mjs';
import {mountVoiceConversation} from './voice-conversation.mjs';
import {mountGroupMediaComposer,mountLocalGroupMedia} from './group-media-composer.mjs';
import {mountGroupMediaPreview} from './group-media-preview.mjs';
import {timeLabel} from './message-interaction-messaging.mjs';
import {chatTools,plainBody,groupNickname,waitForRetry} from './hub-tools.mjs';
// A server-confirmed echo of the exact local send can keep its painted bubble.
// Do not associate a different author/body or a guessed sequence with a local row.
export function promoteGroupPendingRow(pending,entry,viewer,author){
  const row=pending?.node;
  if(!row?.isConnected||pending.state!=='sent'||pending.seq!==entry.seq||
    entry.author!==viewer||pending.body!==entry.body||!!pending.attachment!==!!entry.media||
    pending.attachment&&pending.attachment.type!==entry.media.type)return null;
  const label=row.querySelector(':scope > strong'),bubble=row.querySelector(':scope > p');
  if(!label||!bubble)return null;
  pending.mediaView?.dispose();delete pending.mediaView;
  pending.node=null; // The confirmed row now owns this node, not the outbox.
  label.textContent=author;
  row.querySelector(':scope > .hub-delivery')?.remove();
  delete row.dataset.pending;
  row.renderedBody=entry.body;
  row.quoteContext=pending.quoteContext;
  return row;
}
// Active group conversation; mounted only by the verified installed Social capability.
// Uses the parent's account lifetime and never reads profiles or local media.
export function mountGroupDmPane(root,{api,viewer,heading,back,forwarding,friendAvatar,reactionRequest,create=false,initialPeer,friendChoices=[],signal,makeId=()=>crypto.randomUUID(),enabled=false,refreshMs=4000,feed=null,wallpaper=null,mountPresence=null,media=null,voiceTransport=null}={}){
  if(enabled!==true||signal?.aborted)return null;
  if(!api||typeof viewer!=='string')throw TypeError('A verified group session is required.');
  const doc=root.ownerDocument, life=new AbortController();
  let view=new AbortController(), selected=null, activeOwner=null;
  const outboxes=new Map(); // group id -> unsent rows, kept while this pane lives so leaving and returning loses nothing
  const drafts=new Map(),positions=new Map(),mediaDrafts=new Map();
  let inboxFilter='';
  // Never replay a previous membership's outbox into a new membership.
  // Ordinary back navigation keeps both drafts and idempotency keys intact.
  function forgetMembership(id){
    const queue=outboxes.get(id);
    if(queue)queue.length=0;
    outboxes.delete(id);drafts.delete(id);positions.delete(id);mediaDrafts.delete(id);
  }
  const accessLost=e=>[401,403,404].includes(e?.status);
  let msg,panel,refreshThread=()=>{};
  const lost=()=>life.signal.aborted||signal?.aborted;
  const node=(tag,parent,words='')=>{
    const e=doc.createElement(tag);e.textContent=words;parent.append(e);return e;
  };
  const button=(parent,name,fn,abort)=>{
    const b=node('button',parent,name);b.type='button';
    b.addEventListener('click',()=>{if(!abort.aborted)void fn(b);},{signal:abort});return b;
  };
  const labelInput=(parent,name,tag,max)=>{
    const label=node('label',parent,name+' ');
    const input=node(tag,label);input.maxLength=max;input.required=true;return input;
  };
  const form=(parent,label,work,abort,sync)=>{
    const f=node('form',parent), submit=node('button',f,label);submit.type='submit';
    f.addEventListener('submit',async event=>{
      event.preventDefault();if(submit.disabled||abort.aborted)return;
      submit.disabled=true;status('');
      try{await work();}catch(e){if(!abort.aborted)report(e);}
      finally{submit.disabled=false;sync?.();}
    },{signal:abort});return {f,submit};
  };
  let noticeTimer;
  const status=(value,transient=false)=>{
    if(lost()||!msg)return;
    clearTimeout(noticeTimer);
    msg.classList.toggle('group-confirmation',transient);
    msg.textContent=value;
    if(transient){
      const notice=msg;
      noticeTimer=setTimeout(()=>{if(msg===notice&&!lost())status('');},3000);
    }
  };
  life.signal.addEventListener('abort',()=>clearTimeout(noticeTimer),{once:true});
  const report=e=>status(e?.status===403||e?.status===404?'This group is no longer available.':'Couldn’t complete that. Try again.');
  const close=()=>{view.abort();life.abort();outboxes.clear();drafts.clear();positions.clear();mediaDrafts.clear();root.replaceChildren();signal?.removeEventListener('abort',close);};
  signal?.addEventListener('abort',close,{once:true});

  const groupInitials=label=>label.trim().split(/\s+/).slice(0,2).map(word=>Array.from(word)[0]).join('').toUpperCase()||'#';
  async function showList(position){
    if(lost())return;
    view.abort(); view=new AbortController(); const {signal:at}=view;
    selected=null;activeOwner=null;refreshThread=()=>{};
    root.replaceChildren();root.classList.remove('chat-open');
    if(heading)heading.textContent='Group chats';else node('h2',root,'Group chats');
    panel=node('div',root);panel.className='group-inbox';msg=node('p',root);msg.setAttribute('role','status');
    try{
      const searchHost=node('div',panel);searchHost.className='social-search-clear-field';
      const searchBox=node('input',searchHost);
      searchBox.type='search';searchBox.className='group-inbox-search';
      searchBox.placeholder='Search group chats';searchBox.setAttribute('aria-label','Search group chats');
      searchBox.value=inboxFilter;
      bindSocialSearchClear(searchBox,searchHost,{signal:at});
      let filterRows=()=>{};
      searchBox.addEventListener('input',()=>{inboxFilter=searchBox.value;filterRows();},{signal:at});
      const newGroup=node('details',panel);newGroup.className='group-create';
      const summary=node('summary',newGroup);
      node('span',summary,'+').setAttribute('aria-hidden','true');
      node('span',summary,'New group chat');
      const choices=friendChoices.filter(p=>p?.id!==viewer&&typeof p?.name==='string');
      const {f,submit}=form(newGroup,'Create group',async()=>{
        const peers=[...groupPicks.querySelectorAll('input[type="checkbox"]:checked')].map(box=>box.value);
        if(peers.length>15){status('Choose up to 15 friends.');return;}
        const name=title.value.trim();
        const key=await api.create(name,{signal:at,peers});
        if(!at.aborted){
          await showThread({id:key,title:name,owner:viewer});
          if(peers.length&&selected===key)status(peers.length===1?'1 invitation sent.':peers.length+' invitations sent.',true);
        }
      },at);
      f.className='group-create-form';
      const title=labelInput(f,'Group name','input',80);
      title.placeholder='Friday night crew';
      const preselected=create&&initialPeer;
      if(create){create=false;newGroup.open=true;title.focus({preventScroll:true});}
      const filterHost=node('div',f);filterHost.className='social-search-clear-field';filterHost.hidden=choices.length<6;
      const filter=node('input',filterHost);filter.type='search';filter.placeholder='Filter friends';
      filter.setAttribute('aria-label','Filter friends');filter.hidden=choices.length<6;
      bindSocialSearchClear(filter,filterHost,{signal:at});
      const groupPicks=node('fieldset',f);node('legend',groupPicks,'Friends to invite');
      if(!choices.length)node('p',groupPicks,'No eligible friends to invite yet.');
      for(const person of choices){
        const label=node('label',groupPicks);
        const cb=node('input',label);cb.type='checkbox';cb.value=person.id;cb.checked=preselected===person.id;
        node('span',label,person.name);
      }
      groupPicks.onchange=()=>{
        const n=groupPicks.querySelectorAll(':checked').length;
        groupPicks.querySelector('legend').textContent='Friends to invite · '+n+' / 15';
        for(const cb of groupPicks.querySelectorAll('input'))cb.disabled=n>=15&&!cb.checked;
      };
      groupPicks.onchange();
      filter.oninput=()=>{
        for(const label of groupPicks.querySelectorAll('label'))label.hidden=!label.textContent.toLowerCase().includes(filter.value.trim().toLowerCase());
      };
      f.append(submit);
      panel.setAttribute('aria-busy','true');
      const [groups,invites]=await Promise.all([api.list({signal:at}),api.pending({signal:at})]);
      if(at.aborted||lost())return;
      panel.removeAttribute('aria-busy');
      if(invites.length){
        const requests=node('section',panel);
        requests.className='group-invitations';
        node('h3',requests,'Invitations');
        for(const invite of invites){
          forgetMembership(invite.group);
          const card=node('article',requests);
          const label=node('div',card);
          label.id='group-invite-'+requests.childElementCount;
          node('h4',label,invite.title||'Group invitation');
          if(invite.inviterName)node('p',label,'From '+invite.inviterName);
          const accept=button(card,'Accept',async b=>{
            b.disabled=true;
            try{await api.accept(invite.id,{signal:at});if(!at.aborted)await showList();}
            catch(e){if(!at.aborted)report(e);}finally{b.disabled=false;}
          },at);
          accept.setAttribute('aria-label','Accept invitation');
          accept.setAttribute('aria-describedby',label.id);
        }
      }
      const list=node('div',panel);
      list.className='group-rows';list.setAttribute('role','list');
      const empty=node('p',panel);empty.className='group-empty';empty.setAttribute('role','status');
      const entries=[];
      filterRows=()=>{
        const needle=inboxFilter.trim().toLocaleLowerCase();
        let visible=0;
        for(const entry of entries){
          entry.item.hidden=!!needle&&!entry.title.toLocaleLowerCase().includes(needle)&&!entry.label.toLocaleLowerCase().includes(needle);
          if(!entry.item.hidden)visible++;
        }
        empty.hidden=visible>0;
        empty.textContent=visible?'':entries.length?'No matching group chats.':'No group chats yet.';
      };
      let returned;
      for(const g of groups){
        const item=node('div',list);item.setAttribute('role','listitem');
        const link=button(item,'',row=>showThread(g,row),at);
        const avatar=node('span',link);avatar.setAttribute('aria-hidden','true');
        const name=node('span',link);
        if(g.unread){
          const count=node('strong',link,g.unread>99?'99+':String(g.unread));
          count.setAttribute('aria-hidden','true');
        }
        const entry={item,title:g.title,label:g.title};entries.push(entry);
        const label=value=>{
          entry.label=value;
          avatar.textContent=groupInitials(value);
          name.textContent=value;
          link.setAttribute('aria-label',value+(g.unread?' · '+g.unread+' unread':''));
        };
        label(g.title);
        if(position?.id===g.id)returned=link;
        void groupNickname(viewer,g.id).then(alias=>{
          if(alias&&!at.aborted){label(alias);filterRows();}
        });
      }
      filterRows();
      // Re-anchor by identity only after the new membership list arrives.
      // A renamed or reordered group can occupy a different row on return.
      const scroller=root.closest('.social-scrollbox');
      if(position&&scroller&&!newGroup.open&&!panel.contains(doc.activeElement)){
        const target=returned&&!returned.closest('[hidden]')?returned:summary;
        scroller.scrollTop=target===returned
          ? scroller.scrollTop+returned.getBoundingClientRect().top-scroller.getBoundingClientRect().top-position.top
          : 0;
        target.focus({preventScroll:true});
      }
    }catch(e){if(!at.aborted){panel.removeAttribute('aria-busy');report(e);}}
  }

  async function showThread(g,row){
    if(lost())return;
    view.abort();view=new AbortController();const {signal:at}=view;
    const scroller=root.closest('.social-scrollbox');
    function exitMembership(denied=true){
      if(at.aborted)return;
      const next=showList(); // abort the old pane before forgetting its scroll anchor
      forgetMembership(g.id);
      if(denied)status('This group is no longer available.');
      return next;
    }
    const position=row&&scroller?{id:g.id,top:row.getBoundingClientRect().top-scroller.getBoundingClientRect().top}:null;
    selected=g.id;activeOwner=g.owner;
    root.replaceChildren();
    if(back){
      const previous=back.getAttribute('aria-label');
      back.setAttribute('aria-label','All group chats');
      back.addEventListener('click',e=>{e.stopImmediatePropagation();
        void showList(position);},{capture:true,signal:at});
      at.addEventListener('abort',()=>back.setAttribute('aria-label',previous),{once:true});
    }else button(root,'All group chats',()=>showList(position),at);
    root.classList.add('chat-open');
    const title=heading||node('h2',root);title.textContent=g.title;
    msg=node('p',root);msg.setAttribute('role','status');
    const logViewport=node('div',root);logViewport.className='social-group-log';logViewport.tabIndex=0;
    const loadOlder={};
    const tools=chatTools({onUncover:observeVisible,reload:()=>refreshThread({force:true}),forwarding,heading:title,name:g.title,scroll:logViewport,signal:at,group:true,reactionRequest,older:loadOlder});
    function groupTitle(label){
      tools.info.setName(label);
      if(tools.toggle.lastElementChild?.textContent===label&&tools.toggle.children.length===2)return;
      tools.toggle.replaceChildren();
      const icon=node('span',tools.toggle,groupInitials(label));
      icon.className='social-header-avatar';
      icon.setAttribute('aria-hidden','true');
      node('span',tools.toggle,label);
      tools.toggle.setAttribute('aria-label','Conversation details for '+label);
    }
    groupTitle(g.title);
    const messages=node('ol',logViewport);messages.setAttribute('aria-label','Group messages');
    const voiceView=voiceTransport?mountVoiceConversation({enabled:true,kind:'group',thread:g.id,transport:voiceTransport,signal:at,scroll:logViewport,
      onDelivery:()=>refreshThread({force:true}),onError:message=>status(message)}):null;
    let marked=0,marking=false,from=g.firstUnread??undefined,firstRender=true,more=false;
    let seen=0,reading=false,pinStart;
    // A deep link is a separate authorized window, never an advance of the read cursor.
    // Keep the original unread window and its scroll anchor for the trip back.
    let returnAnchor;
    const resume=button(root,'Return to conversation',async()=>{
      if(pinStart===undefined)return;
      pinStart=undefined;
      try{
        await refreshThread({force:true});
        if(at.aborted)return;
        const row=rowsBySeq.get(returnAnchor?.seq);
        if(row)logViewport.scrollTop+=row.getBoundingClientRect().top-logViewport.getBoundingClientRect().top-returnAnchor.offset;
        else logViewport.scrollTop=returnAnchor?.y??0;
        resume.hidden=true;
        void acknowledge();
      }catch(e){pinStart=resume.windowStart;if(!at.aborted)report(e);}
    },at);
    resume.className='social-group-latest';resume.hidden=true;
    // A historical read is also an access check. Invalidate the entire active
    // view immediately on denial, including overlays and private previews.
    async function readWindow(cursor,signal=at){
      try{return await api.read(g.id,{...cursor,signal});}
      catch(error){
        if(!signal.aborted&&accessLost(error))await exitMembership();
        throw error;
      }
    }
    let locating=0;
    loadOlder.locate=async (id,valid,expected)=>{
      if(!valid())return false;
      const target=Number(id);
      if(!Number.isSafeInteger(target)||target<1||at.aborted)return false;
      if(pinStart===undefined){
        const top=logViewport.getBoundingClientRect().top;
        const row=[...messages.children].find(el=>el.dataset.seq&&el.getBoundingClientRect().bottom>top);
        returnAnchor={seq:Number(row?.dataset.seq),offset:row?row.getBoundingClientRect().top-top:0,y:logViewport.scrollTop};
      }
      const requestNo=++revision;
      locating=requestNo;
      let page;
      try{page=await readWindow({from:target});}
      finally{if(locating===requestNo)locating=0;}
      const original=page.messages[0];
      if(at.aborted||requestNo!==revision||original?.seq!==target||!valid())return false;
      if(expected&&(expected.body!==original.body||expected.sender!==original.author))return false;
      pinStart=target;resume.windowStart=target;reading=false;
      renderPinWindow(page);
      // A previous send confirmation can otherwise cover the selected message.
      if(msg.classList.contains('group-confirmation'))status('');
      return true;
    };
    let renderPinWindow;
    at.addEventListener('abort',()=>{
      positions.delete(g.id);
      if(pinStart!==undefined||from!==undefined||logViewport.scrollHeight-logViewport.scrollTop-logViewport.clientHeight<28)return;
      const top=logViewport.getBoundingClientRect().top;
      const row=[...messages.children].find(el=>el.dataset.seq&&el.getBoundingClientRect().bottom>top);
      if(row)positions.set(g.id,{seq:Number(row.dataset.seq),offset:row.getBoundingClientRect().top-top});
    },{once:true});
    const canMark=()=>!at.aborted&&pinStart===undefined&&doc.visibilityState==='visible'&&!tools.covered();
    function observeVisible(){
      if(!canMark())return;
      // A previous page can still have a pending receipt. Never inspect
      // the new page until it has its own reading gesture.
      if(!reading||seen>=previousNewest){void acknowledge();return;}
      const box=logViewport.getBoundingClientRect();
      for(const row of messages.children){
        // Optimistic rows have no server sequence. Never let their missing
        // value replace the cursor or mark a message beyond the delivered page.
        const position=Number(row.dataset.seq);
        if(!Number.isSafeInteger(position)||position<1)break;
        if(position<=seen)continue;
        const bounds=row.getBoundingClientRect();
        // A jump past an unread row cannot move the cumulative cursor.
        if(bounds.bottom>box.bottom+1||bounds.bottom<=box.top)break;
        seen=position;
      }
      void acknowledge();
      next.hidden=!(from!==undefined&&more&&seen>=previousNewest);
    }
    const readIntent=()=>{reading=true;observeVisible();};
    for(const event of ['touchstart','wheel','keydown','pointerdown'])
      logViewport.addEventListener(event,readIntent,{signal:at,passive:true});
    logViewport.addEventListener('scroll',observeVisible,{signal:at,passive:true});
    async function acknowledge(){
      if(!api.mark||marking||seen<=marked)return;
      marking=true;
      try{
        // Keep one request in flight. If the reader moved on during it,
        // send only the latest contiguous position they actually saw.
        while(seen>marked&&canMark()){
          const position=seen;
          await api.mark(g.id,position,{signal:at});
          marked=position;
        }
      }
      catch(error){
        // Only retry transient cursor failures. A denied mark means we
        // cannot keep displaying this read window while a lookup completes.
        if(accessLost(error))await exitMembership();
      }
      finally{marking=false;}
    }
    const jump=button(root,'New messages ↓',()=>{
      logViewport.scrollTop=logViewport.scrollHeight;jump.hidden=true;
      readIntent();
    },at);
    jump.className='social-group-latest';jump.hidden=true;
    const next=button(root,'Continue reading',async()=>{
      next.hidden=true;
      from=previousNewest+1;
      firstRender=true;
      reading=false;
      try{await refreshThread({force:true});}catch(e){if(!at.aborted)report(e);}
    },at);
    next.hidden=true;
    const env=doc.defaultView;
    const rowsBySeq=new Map();
    let timer,revision=0,readInFlight,previousNewest=0,tick=0,sending=false;
    at.addEventListener('abort',()=>env.clearInterval(timer),{once:true});
    // Unsent rows: shown at once below everything the server has confirmed, in the order they were typed.
    // "Sending" stays quiet through dropped connections; the same id is reused on every retry so the server
    // returns the original message, never a duplicate. Only a real failure shows Retry. Order comes from the server's seq.
    if(!outboxes.has(g.id))outboxes.set(g.id,[]);
    const outbox=outboxes.get(g.id);
    at.addEventListener('abort',()=>{
      // A retry button closes over this pane. Keep only delivery data while away.
      for(const row of outbox){
        row.mediaView?.dispose();delete row.mediaView;
        if(row.attachment&&row.mediaAttempted&&row.state==='pending')row.state='error';
        delete row.node;delete row.quoteContext;
      }
      if(!outbox.length)outboxes.delete(g.id);
    },{once:true});
    let lastPage=new Map();
    function paintUnsent(){
      if(at.aborted)return;
      const following=logViewport.scrollHeight-logViewport.clientHeight-logViewport.scrollTop<28;
      let blocked=false;
      for(const row of outbox){
        if(!row.node?.isConnected){
          const li=row.node=doc.createElement('li');
          li.dataset.mine='true';
          // One entrance for a new send; no replay on retry or returning to
          // an existing outbox, and no cancellation at acknowledgement.
          if(!row.presented){li.dataset.arrival='true';row.presented=true;}
          node('strong',li,'You');
          const p=node('p',li,plainBody(row.body));tools.size(p,p.textContent);p.style.whiteSpace='pre-wrap';p.style.overflowWrap='anywhere';
          if(row.attachment)row.mediaView=mountLocalGroupMedia(li,row.attachment,{signal:at});
          row.quoteContext=undefined;
        }
        const state=row.state!=='pending'?row.state:blocked?'waiting':
          env.navigator.onLine===false?'offline':'pending';
        blocked ||= state==='error';
        const visual=state==='error'?'unconfirmed':state;
        if(row.node.dataset.pending!==visual)row.node.dataset.pending=visual;
        tools.delivery(row.node,state,()=>{
          if(row.state!=='error'||!outbox.includes(row))return;
          row.state='pending';row.attempts=0;row.mediaAttempted=false;paintUnsent();void pumpSends();
        });
        const reply=row.body.match(/^↪ \[(\d+)\]/)?.[1];
        if(reply){
          const context=lastPage.get(reply)?.body??'';
          if(row.quoteContext!==context){
            row.node.querySelector('.chat-quote')?.remove();
            tools.quote(row.node,row.body,lastPage);
            const quote=row.node.querySelector('.chat-quote');
            if(quote)row.node.querySelector('p').before(quote);
            row.quoteContext=context;
          }
        }
        const index=rowsBySeq.size+outbox.indexOf(row);
        if(messages.children[index]!==row.node)messages.insertBefore(row.node,messages.children[index]||null);
      }
      if(following&&outbox.length)logViewport.scrollTop=logViewport.scrollHeight;
    }
    for(const event of ['online','offline'])env.addEventListener(event,paintUnsent,{signal:at});
    // A confirmed send can belong to a later page. Never splice it into
    // unread history or wait for the reader to catch up to free a slot.
    function reconcileSends(){
      let later=false;
      for(let i=outbox.length-1;i>=0;i--){
        const row=outbox[i];
        if(row.state!=='sent')continue;
        if(!rowsBySeq.has(row.seq)){
          if(firstRender||!more||from===undefined&&pinStart===undefined||row.seq<=previousNewest)continue;
          later=true;
        }
        row.mediaView?.dispose();delete row.mediaView;
        row.node?.remove();
        outbox.splice(i,1);
      }
      if(later)status('Sent to the latest messages.',true);
      return later;
    }
    async function pumpSends(){
      if(sending)return;sending=true;
      try{
        for(;;){
          const row=outbox.find(r=>r.state!=='sent');
          if(!row||row.state==='error'||at.aborted)return;
          for(;;){
            if(at.aborted)return;
            if(env.navigator.onLine===false){await waitForRetry(at,5000,true);continue;}
            try{
              if(row.attachment)row.mediaAttempted=true;
              const seq=row.attachment
                ? await media.send(g.id,row.attachment,row.body,{signal:at})
                : await api.send(g.id,row.id,row.body,{signal:at});
              if(at.aborted)return;
              row.state='sent';row.seq=Number(seq);
              const later=reconcileSends();
              paintUnsent();
              // A historical jump owns the next render. A forced read here
              // would invalidate its access-checked result during navigation.
              void refreshThread({force:!later&&!locating}).catch(()=>{});
              break;
            }catch(e){
              if(at.aborted)return;
              if(row.attachment){
                // A failed or interrupted upload may already have committed.
                // Only an explicit retry with its immutable client ID is safe.
                row.state='error';paintUnsent();
                if(accessLost(e))void refreshThread({force:true}).catch(error=>{
                  if(accessLost(error))void exitMembership();
                });
                return;
              }
              if(accessLost(e))return exitMembership();
              const transient=e.status===undefined||[429,502,503,504].includes(e.status)||e.name==='TypeError';
              if(transient&&++row.attempts<=6){await waitForRetry(at,e.status===429?15000:Math.min(15000,1000*2**(row.attempts-1)),e.status!==429);continue;}
              row.state='error';paintUnsent();return;
            }
          }
        }
      }finally{sending=false;}
    }
    try{
      // Both endpoints independently enforce membership. Start them together,
      // but attach no private history, roster or composer until both complete
      // and the roster confirms the current viewer.
      const [members,initialPage]=await Promise.all([
        api.members(g.id,{signal:at}),
        api.read(g.id,{from,signal:at})
      ]);
      if(at.aborted)return;
      const names=new Map(members.map(m=>[m.id,m.name]));
      if(!names.has(viewer))throw Object.assign(new Error('Not a member'),{status:403});
      voiceView?.authorize();
      // A search page has its own cursor. Never render it into the timeline,
      // enqueue a read receipt, or store a second copy of the whole history.
      const bounds=(rows,start,hasMore,before)=>({
        earlier:rows.length>0&&(start===undefined?hasMore:rows[0].seq>1),
        newer:before!==undefined||start!==undefined&&hasMore
      });
      loadOlder.bounds=()=>bounds([...lastPage.values()],pinStart??from,more);
      loadOlder.page=async(cursor,signal)=>{
        const page=await readWindow(cursor,signal);
        const entries=new Map(page.messages.map(m=>[String(m.seq),{
          body:m.body,sentAt:m.sentAt,sender:m.author,mine:m.author===viewer,
          author:m.author===viewer?'You':m.author===null?'Deleted player':names.get(m.author)||'Group member'
        }]));
        return {entries,...bounds(page.messages,cursor.from,page.more,cursor.before)};
      };
      // Shared group wallpaper: mounted only when the parent passes the released, verified control, and only after the
      // server's member list confirms this viewer. It lives and dies with this thread view; a failure never stops chat.
      void tools.identify(viewer,g.id,groupTitle,names);
      const roster=node('section',tools.info.members);
      const eligible=new Set(friendChoices.map(person=>person.id));
      const photo=(parent,person)=>{
        if(friendAvatar&&eligible.has(person.id)&&person.id!==viewer)
          return friendAvatar(parent,person.id,person.name,'hub-member-photo');
      };
      let rosterKey;
      const drawMembers=list=>{
        const key=JSON.stringify(list);
        if(key===rosterKey)return;
        rosterKey=key;
        tools.info.refreshMembers?.(list);tools.info.people(list,photo);roster.replaceChildren();
        node('h3',roster,'Members · '+list.length);
        for(const m of list){
          const line=node('div',roster);line.className='hub-member-line';
          if(!photo(line,m)){
            const initials=node('span',line,m.name.split(/\s+/).slice(0,2).map(part=>Array.from(part)[0]).join('').toUpperCase());
            initials.className='hub-member-photo';initials.setAttribute('aria-hidden','true');
          }
          node('span',line,m.name+(m.id===g.owner?' · Owner':''));
          // Group membership alone never grants presence visibility.
          if(m.id!==viewer&&typeof mountPresence==='function'){
            try{mountPresence(line,m.id);}catch{/* Status cannot break chat. */}
          }
        }
      };
      if(api.block){
        const area=tools.info.block;
        const {f,submit}=form(area,'Block in group chats',async()=>{
          await api.block(g.id,person.value,{signal:at});
          if(at.aborted)return;
          await refreshThread({force:true});
          if(!at.aborted)notice.textContent='Player blocked in group chats.';
        },at);
        const person=node('select',f);person.required=true;
        person.setAttribute('aria-label','Member to block');
        const notice=node('p',area);notice.setAttribute('role','status');
        const update=list=>{
          person.replaceChildren();
          node('option',person,'Choose a member').value='';
          for(const m of list)if(m.id!==viewer)node('option',person,m.name).value=m.id;
          tools.info.showBlock(person.options.length>1);
        };
        f.append(submit);
        tools.info.refreshMembers=update;
      }
      drawMembers(members);
      tools.toggle.addEventListener('click',async()=>{
        try{
          const current=await api.members(g.id,{signal:at});
          if(at.aborted)return;
          if(!current.some(m=>m.id===viewer))return exitMembership();
          drawMembers(current);
          for(const m of current)names.set(m.id,m.name);
        }catch(e){
          if(accessLost(e))await exitMembership();
        }
      },{signal:at});
      if(typeof wallpaper==='function'){
        const background=doc.createElement('details');background.className='social-group-background';
        node('summary',background,'Chat background');
        const menu=node('div',background);menu.className='social-wallpaper-menu';
        tools.info.customize.append(background);
        try{wallpaper({menu,canvas:logViewport,group:g.id,signal:at});}
        catch{background.remove();}
        at.addEventListener('abort',()=>background.remove(),{once:true});
      }
      let snapshot;
      const render=page=>{
        if(at.aborted)return;
        const signature=JSON.stringify([from,page.more,page.messages]);
        if(!firstRender&&snapshot===signature&&!outbox.some(row=>row.state==='sent'&&rowsBySeq.has(row.seq))){
          void voiceView?.refresh();
          void tools.refreshReactions();
          return;
        }
        snapshot=signature;
        const following=from===undefined&&logViewport.scrollHeight-logViewport.clientHeight-logViewport.scrollTop<28;
        const top=logViewport.getBoundingClientRect().top;
        const anchor=!following&&[...messages.children].find(row=>row.getBoundingClientRect().bottom>top);
        const y=anchor?anchor.getBoundingClientRect().top:0;
        more=page.more;
        lastPage=new Map(page.messages.map(m=>[String(m.seq),m]));
        const kept=new Set(page.messages.map(entry=>entry.seq));
        for(const [seq,row] of rowsBySeq)if(!kept.has(seq)){row.privatePreview?.dispose();row.remove();rowsBySeq.delete(seq);}
        let cursor=messages.firstChild;
        for(const entry of page.messages){
          let row=rowsBySeq.get(entry.seq);
          if(!row){
            const pending=outbox.find(item=>item.seq===entry.seq);
            const author=entry.author===null?'Deleted player':names.get(entry.author)||'Group member';
            row=promoteGroupPendingRow(pending,entry,viewer,author);
            if(!row){
              row=doc.createElement('li');
              node('strong',row,author);
              const p=node('p',row,plainBody(entry.body));tools.size(p,p.textContent);p.style.whiteSpace='pre-wrap';p.style.overflowWrap='anywhere';
            }
            row.dataset.mine=String(entry.author===viewer);row.dataset.seq=String(entry.seq);
            if(entry.author!==viewer){
              const name=row.querySelector('strong').textContent;
              const time=timeLabel(entry.sentAt);
              if(time)node('time',row.querySelector('strong'),time).dateTime=entry.sentAt;
              const initials=name.trim().split(/\s+/).slice(0,2).map(word=>Array.from(word)[0]).join('');
              const badge=photo(row,{id:entry.author,name})||node('span',row,initials.toUpperCase());
              badge.className='social-bubble-avatar';
              badge.setAttribute('aria-hidden','true');
            }
            if(entry.author!==viewer&&api.report){
              const options=row.moderation=doc.createElement('details');
              node('summary',options,'Report or block');
              const {f,submit}=form(options,'Submit report',async()=>{
                await api.report(g.id,entry.seq,reason.value,{signal:at});
                if(!at.aborted){options.open=false;tools.closeMenu();status('Report submitted.',true);}
              },at);
              const label=node('label',f,'Report reason ');
              const reason=node('select',label);
              for(const choice of ['harassment','spam','other'])node('option',reason,choice).value=choice;
              f.append(submit);
              if(entry.author&&api.block)button(options,'Block in group chats',async b=>{
                b.disabled=true;
                try{
                  await api.block(g.id,entry.author,{signal:at});
                  await refreshThread({force:true});
                  if(!at.aborted){tools.closeMenu();status('Player blocked in group chats.',true);}
                }catch(e){if(!at.aborted)report(e);}finally{b.disabled=false;}
              },at);
            }
            if(!firstRender&&following&&entry.seq>previousNewest&&entry.author!==viewer)row.dataset.arrival='true';
            rowsBySeq.set(entry.seq,row);
          }
          if(row===cursor)cursor=cursor.nextSibling;
          else messages.insertBefore(row,cursor);
        }
        const byId=lastPage;
        const voiceRows=[];
        tools.update(page.messages.map((entry,index)=>{
          const row=rowsBySeq.get(entry.seq),trigger=row.querySelector('p');
          if(row.renderedBody!==entry.body){
            if(row.renderedBody!==undefined){
              trigger.textContent=plainBody(entry.body);
              tools.size(trigger,trigger.textContent);
              row.querySelector('.chat-quote')?.remove();
              row.quoteContext=undefined;
            }
            row.renderedBody=entry.body;
          }
          const prev=page.messages[index-1];
          const gap=Date.parse(entry.sentAt)-Date.parse(prev?.sentAt);
          const block=String(!!entry.author&&entry.author===prev?.author&&gap>=0&&gap<=300000&&
            new Date(entry.sentAt).toDateString()===new Date(prev.sentAt).toDateString()&&!entry.body.startsWith('↪ ['));
          if(row.dataset.block!==block)row.dataset.block=block;
          const ref=entry.body.match(/^↪ \[(\d+)\]/);
          if(ref){
            const context=byId.get(ref[1]);
            if(row.quoteContext!==(context?.body??'')){
              row.querySelector('.chat-quote')?.remove();
              tools.quote(row,entry.body,byId);
              const quote=row.querySelector('.chat-quote');
              if(quote)trigger.before(quote);
              row.quoteContext=context?.body??'';
            }
          }
          const metadata=media&&entry.media;
          const key=metadata?JSON.stringify(metadata):null;
          if(row.mediaKey!==key){
            row.privatePreview?.dispose();row.privatePreview=null;row.mediaKey=key;
            if(metadata){
              row.privatePreview=mountGroupMediaPreview(row,{enabled:true,group:g.id,metadata,transport:media,signal:at});
              trigger.before(row.privatePreview.element);
            }
          }
          const revoke=metadata&&entry.author===viewer?async()=>{
            if(at.aborted||rowsBySeq.get(entry.seq)!==row||row.mediaKey!==key||row.revoking)return;
            row.revoking=true;
            try{
              await media.revoke(g.id,metadata,{signal:at});
              if(at.aborted)return;
              row.privatePreview?.dispose();row.privatePreview=null;
              await refreshThread({force:true});
            }catch(error){if(!at.aborted)report(error);}
            finally{row.revoking=false;}
          }:null;
          if(voiceView&&!metadata&&entry.body==='Voice message')voiceRows.push({id:entry.seq,body:entry.body,host:row,removed_at:entry.removed_at});
          const voiceAction=voiceView&&!metadata&&entry.body==='Voice message'?voiceView.action(entry.seq,entry.author===viewer):null;
          return {id:entry.seq,editable:entry.author===viewer&&!metadata,author:row.querySelector('strong').firstChild.textContent,body:entry.body,sentAt:entry.sentAt,trigger,row,...(metadata?{media:{...metadata,...(revoke&&{revoke})}}:voiceAction?{media:voiceAction}:{})};
        }));
        voiceView?.observe(voiceRows);
        const latest=page.messages.at(-1)?.seq??0;
        if(!firstRender&&from===undefined&&pinStart===undefined&&latest>previousNewest&&
            page.messages.some(m=>m.seq>previousNewest&&m.author&&m.author!==viewer))tools.incoming();
        if(firstRender){
          logViewport.scrollTop=from===undefined?logViewport.scrollHeight:0;
          firstRender=false;
        }else if(following){logViewport.scrollTop=logViewport.scrollHeight;jump.hidden=true;}
        else{
          if(anchor?.isConnected)logViewport.scrollTop+=anchor.getBoundingClientRect().top-y;
          if(from===undefined&&latest>previousNewest)jump.hidden=false;
        }
        previousNewest=latest;
        reconcileSends();
        paintUnsent();
        next.hidden=!(from!==undefined&&more&&seen>=latest&&latest>0);
      };
      renderPinWindow=page=>{
        render(page);
        next.hidden=true;jump.hidden=true;resume.hidden=false;
      };
      refreshThread=async({force=false}={})=>{
        if(at.aborted)return;
        if(locating&&!force)return;
        if(readInFlight&&!force)return readInFlight;
        const requestNo=++revision;
        const request=(async()=>{
          try{
            const page=await readWindow({from:pinStart??from});
            if(requestNo===revision){
              if(pinStart!==undefined)renderPinWindow(page);
              else render(page);
              tools.info.recheckHistory();
            }
          }catch(e){
            if(at.aborted||requestNo!==revision)return;
            throw e;
          }
        })();
        readInFlight=request;
        try{await request;}finally{if(readInFlight===request)readInFlight=null;}
      };
      render(initialPage);tools.info.recheckHistory();if(at.aborted)return;
      timer=env.setInterval(()=>{
        if(at.aborted||doc.visibilityState==='hidden'||env.navigator.onLine===false)return;
        // With the realtime wake-up healthy this is only a safety net (every 5th tick); none while the feed dozes
        // (the untouched screen still gets wake-ups within ~1 min, and any tap reconnects and catches up).
        if(feed?.connected&&(feed.dozing||++tick%5))return;
        void refreshThread().catch(()=>{});
      },Math.max(3000,refreshMs));
      // Wake-ups: 'connect' catches up after any (re)connection, 'change' means the server has something new.
      if(feed)at.addEventListener('abort',feed.subscribe(()=>{void refreshThread().catch(()=>{});}),{once:true});
      paintUnsent();void pumpSends();
      let picker=null;
      const {f,submit}=form(root,'Send',async()=>{
        const attachment=mediaDrafts.get(g.id);
        if(picker?.busy()||!attachment&&!draft.value.trim())return;
        const body=attachment?tools.encode(draft.value.trim()||(attachment.type==='image/gif'?'GIF':'Photo')).trim():tools.encode(draft.value);
        if(body.length>2000){status('Shorten the reply before sending.');return;}
        if(outbox.length>=12){status('Several messages are still sending. Wait a moment, or retry the one that failed.');return;}
        // Never blocked: queue, clear the box and return; delivery continues in the background.
        outbox.push({id:attachment?.clientId??makeId(),body,state:'pending',attempts:0,...(attachment&&{attachment})});
        picker?.clear();
        drafts.delete(g.id);draft.value='';tools.reset();draft.focus({preventScroll:true});draft.rows=1;draft.oninput();
        paintUnsent();void pumpSends();
      },at,()=>syncSend());
      const syncSend=()=>{const attachment=mediaDrafts.has(g.id);draft.required=!attachment;submit.disabled=!!picker?.busy()||!attachment&&!draft.value.trim();};
      const draft=labelInput(f,'Message','textarea',2000);
      f.className='chat-group-compose social-composer';draft.placeholder='Message group';draft.rows=1;
      draft.setAttribute('aria-label','Message');
      f.append(submit);
      const fit=tools.composer(draft,f,submit);
      const voiceRow=voiceView?.composer(f,()=>!tools.encode('')&&!mediaDrafts.has(g.id)&&!picker?.busy());
      draft.value=drafts.get(g.id)||'';
      draft.oninput=()=>{syncSend();fit();};
      draft.oninput();
      draft.addEventListener('input',()=>drafts.set(g.id,draft.value),{signal:at});
      if(media){
        picker=mountGroupMediaComposer(f,{signal:at,getDraft:()=>mediaDrafts.get(g.id),saveDraft:value=>{
          if(value)mediaDrafts.set(g.id,value);else mediaDrafts.delete(g.id);
        },onChange:syncSend,canChoose:()=>voiceRow?.dataset.stage!=='active'});
        syncSend();
      }
      if(from===undefined){
        const pos=positions.get(g.id),row=pos&&rowsBySeq.get(pos.seq);
        if(row)logViewport.scrollTop+=row.getBoundingClientRect().top-logViewport.getBoundingClientRect().top-pos.offset;
        else logViewport.scrollTop=logViewport.scrollHeight;
      }
      if(activeOwner===viewer){
        const choices=friendChoices.filter(person=>!names.has(person.id));
        if(!choices.length)node("p",tools.info.invite,"All available friends are already members.");
        if(choices.length){
          const {f:inviteForm,submit:inviteSubmit}=form(tools.info.invite,'Send invitation',async()=>{
            await api.invite(g.id,select.value,{signal:at});status('Invitation sent.');
          },at);
          const label=node('label',inviteForm,'Invite a friend ');
          const select=node('select',label);for(const p of choices){const o=node('option',select,p.name);o.value=p.id;}
          inviteForm.append(inviteSubmit);
        }
        const successors=members.filter(person=>person.id!==viewer);
        if(successors.length){
          const {f:transferForm,submit:transferSubmit}=form(tools.info.members,'Transfer ownership',async()=>{
            await api.transfer(g.id,nextOwner.value,{signal:at});
            if(!at.aborted)await showList();
          },at);
          const label=node('label',transferForm,'New group owner ');
          const nextOwner=node('select',label);
          const blank=node('option',nextOwner,'Choose a member');blank.value='';nextOwner.required=true;
          for(const p of successors){const o=node('option',nextOwner,p.name);o.value=p.id;}
          transferForm.append(transferSubmit);
        }
      }
      button(tools.settings,'Refresh messages',async()=>{try{await refreshThread();}catch(e){if(!at.aborted)report(e);}},at);
      const leaveBox=node('div',tools.info.leave);node('p',leaveBox,'Leave this conversation? You’ll need a new invitation to return.');
      button(leaveBox,'Confirm leave group',async b=>{
        b.disabled=true;
        try{await api.leave(g.id,{signal:at});await exitMembership(false);}
        catch(e){if(!at.aborted)report(e);}finally{b.disabled=false;}
      },at);
    }catch(e){if(accessLost(e))await exitMembership();else if(!at.aborted){messages.replaceChildren();report(e);}}
  }
  void showList();
  return {close,refresh:()=>selected?refreshThread():showList()};
}
