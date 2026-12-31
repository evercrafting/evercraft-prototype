import {messageMatcher,chatLinks as links,addLinkCard} from './chat-local.mjs';
import {sharedPinsReleased,textChangesReleased} from './pins-release.mjs';

const paths={
  bell:'M5 10a7 7 0 0 1 14 0l2 7H3l2-7M10 20q2 3 4 0',
  speaker:'M3 9h4l6-5v16l-6-5H3ZM16 8q4 4 0 8M19 5q7 7 0 14',
  back:'M15 5l-7 7 7 7',next:'M9 5l7 7-7 7',
  group:'M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M12 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M16 4a3.5 3.5 0 0 1 0 6.8M22 21v-2a5 5 0 0 0-4-5',
  user:'M19 21v-2a5 5 0 0 0-5-5h-4a5 5 0 0 0-5 5v2M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  add:'M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M12 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M16 11h6m-3-3v6',
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
  media:'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2M3 17l5-5 4 4 4-6 5 6M10 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0',
  pin:'M9 3h6l-1 7 4 4v1H6v-1l4-4-1-7ZM12 15v7',
  palette:'M21 12c0 7-9 1-9 6 0 1 2 3 0 3a9 9 0 1 1 9-9ZM7 11h.4M10 7h.4M15 7h.4M17 11h.4',
  leave:'M11 4H4v16h7M9 12h12m-5-5 5 5-5 5',
  block:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M6 18 18 6',
  more:'M5 12h.1M12 12h.1M19 12h.1'
};
function el(parent,tag,cls,text=''){
  const n=document.createElement(tag);n.className=cls;n.textContent=text;parent.append(n);return n;
}
function icon(parent,key){
  const box=el(parent,'span','hub-icon');
  box.setAttribute('aria-hidden','true');
  if(key==='letters')box.textContent='Aa';
  else box.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="'+(key==='more'?3.6:1.7)+'" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[key]+'"/></svg>';
  return box;
}
function button(parent,title,handler,cls='hub-row',symbol){
  const b=el(parent,'button',cls);b.type='button';b.onclick=handler;
  if(symbol)icon(b,symbol);
  el(b,'span','hub-label',title);
  if(cls==='hub-row')icon(b,'next');
  return b;
}
const stamp=new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
const date=value=>Number.isFinite(Date.parse(value))?stamp.format(new Date(value)):'';
// All detail views are owned by one chat lifetime. Keep forms mounted and
// clear derived content on close. Only the current authorized rows are used.
export function conversationInfo({unpin,alerts,reload,forwarding,host,sheet,name,group,signal,addGroup,request,getRecords,plainBody,jump,expand,older}){
  sheet.classList.add('conversation-info');
  const header=el(sheet,'header','hub-head');
  const back=button(header,'Done',()=>hasParent()?go():sheet.close(),'hub-icon-button','back');
  const title=el(header,'strong','', 'Conversation details');
  title.setAttribute('role','heading');title.setAttribute('aria-level','1');
  const more=button(header,'More actions',()=>go('Actions'),'hub-icon-button','more');
  const main=el(sheet,'div','hub-main');
  const hero=el(main,'div','hub-hero');
  const avatar=icon(hero,group?'group':'user');
  const fallback=avatar.firstChild;
  const peer=group?null:host.querySelector('.social-header-avatar');
  function syncAvatar(){
    const photo=peer?.querySelector('img');
    avatar.replaceChildren(photo?.src?photo.cloneNode():fallback);
  }
  const avatarChanges=new MutationObserver(syncAvatar);
  if(peer){
    avatarChanges.observe(peer,{childList:true,subtree:true,attributes:true,attributeFilter:['src']});
    syncAvatar();
  }
  const identity=el(hero,'h2','',name);
  const subtitle=el(hero,'small','',group?'Group chat':'Direct message');
  const shortcuts=el(main,'div','hub-shortcuts');
  const roster=el(main,'div','hub-roster');
  const pages=new Map();
  let current='',previous=0,active,viewer,thread,names,shared=[],serial=0,loaded=false;
  function panel(label){
    if(!pages.has(label)){
      const area=el(sheet,'div','hub-panel');area.hidden=true;
      pages.set(label,area);
    }
    return pages.get(label);
  }
  // These actions open from a message, without visiting conversation details.
  function hasParent(){return current&&!source&&!revision;}
  function go(label=''){
    if(!current){previous=sheet.scrollTop;active=document.activeElement;}
    if(label!=='Forward text')clearForward();
    if(label!=='Edit message'&&label!=='Remove message')clearRevision();
    cancelLookup();clearBrowse();alerts.refresh();current=label;title.textContent=label||'Conversation details';
    sheet.setAttribute('aria-label',title.textContent);
    main.hidden=!!label;more.hidden=!!label||!controls.childElementCount;
    back.querySelector('.hub-label').textContent=hasParent()?'Back to details':'Done';
    for(const [key,n] of pages)n.hidden=key!==label;
    if(label==='Search conversation'||label==='Media, links and files')browse(label);
    if(label==='Pinned messages'){watchAttachments();syncPinPhotos();void refresh();}
    sheet.scrollTop=label?0:previous;
    if(label==='Nicknames'){resetNickname?.();nick.querySelector('input')?.focus({preventScroll:true});}
    else if(label==='Search conversation')searchPage.querySelector('input').focus({preventScroll:true});
    else if(label)back.focus({preventScroll:true});
    else if(active?.isConnected)active.focus({preventScroll:true});
    const target=label?pages.get(label):main;
    if(target&&!matchMedia('(prefers-reduced-motion:reduce)').matches)
      target.animate([{opacity:.45,translate:(label?12:-12)+'px 0'},{opacity:1,translate:'none'}],{duration:165,easing:'ease-out'});
  }
  sheet.addEventListener('cancel',e=>{if(hasParent()){e.preventDefault();go();}});
  sheet.onclose=()=>{if(!sheet.open){cancelLookup();current='';clearBrowse();clearForward();clearRevision();}};
  function shortcut(label,symbol,handler){
    return button(shortcuts,label,handler,'hub-shortcut',symbol);
  }
  function section(label){
    const wrap=el(main,'div','hub-section');el(wrap,'h3','',label);
    return el(wrap,'div','hub-rows');
  }
  const info=section('Chat information'),actions=section('Actions'),privacy=section('Privacy and support');
  function row(parent,label,symbol,dest=label){
    panel(dest);return button(parent,label,()=>go(dest),'hub-row',symbol);
  }
  const invite=panel('Invites and requests');
  const addShortcut=shortcut('Add','add',()=>go('Invites and requests'));addShortcut.hidden=true;
  if(addGroup){addShortcut.hidden=false;addShortcut.onclick=addGroup;}
  const nick=panel('Nicknames');
  let resetNickname;
  function nickname(key,onName){
    const label=el(nick,'label','hub-nickname',(group?'Group':'Chat')+' nickname · this device');
    const field=el(label,'input','');
    field.maxLength=80;field.placeholder=name;field.enterKeyHint='done';field.autocomplete='off';
    const note=el(nick,'small','hub-nick-note');
    note.setAttribute('role','status');
    button(nick,'Save nickname',()=>save(field.value.trim()),'hub-save-name');
    const remove=button(nick,'Remove nickname',()=>save(''),'hub-remove-name');
    let confirmed='',draft=false;
    const hint='Only you see this name on this device.';
    function apply(value){
      if(value!==confirmed)onName(value||name);
      confirmed=value;
      remove.hidden=!value;
      if(!draft)field.value=value;
      note.textContent=draft?'Nickname changed in another tab. Save to replace it.':hint;
    }
    const stored=()=>(localStorage.getItem(key)||'').slice(0,80);
    function read(){
      try{apply(stored());}
      catch{note.textContent='Could not read the nickname on this device.';}
    }
    function save(value){
      if(signal.aborted||!sheet.open||current!=='Nicknames')return;
      try{
        // The storage event can still be queued when the user taps Save.
        const latest=stored();
        if(latest!==confirmed&&latest!==value){
          draft=true;apply(latest);return;
        }
        if(value)localStorage.setItem(key,value);
        else localStorage.removeItem(key);
      }catch{note.textContent='Could not save the nickname. Try again.';return;}
      draft=false;apply(value);sheet.close();
    }
    field.oninput=()=>{
      draft=field.value!==confirmed;
      if(!draft)note.textContent=hint;
    };
    field.onkeydown=e=>{
      if(e.key!=='Enter'||e.isComposing||e.keyCode===229||e.defaultPrevented)return;
      e.preventDefault();save(field.value.trim());
    };
    resetNickname=()=>{draft=false;field.value=confirmed;read();};
    window.addEventListener('storage',e=>{
      if(e.key===key||e.key===null)read();
    },{signal});
    remove.hidden=true;
    read();
  }
  const nickButton=shortcut('Nicknames','letters',()=>go('Nicknames'));nickButton.hidden=true;
  const searchPage=panel('Search conversation');
  shortcut('Search','search',()=>go('Search conversation'));
  const customize=panel('Customize');
  const customButton=shortcut('Customize','palette',()=>go('Customize'));customButton.hidden=true;
  const gallery=panel('Media, links and files');
  row(info,'Media, links and files','media');
  const inviteRow=row(info,'Invites and requests','add');inviteRow.hidden=true;
  const sharedPanel=el(panel('Pinned messages'),'div','hub-shared');
  row(info,'Pinned messages','pin');
  const mutePage=panel('Mute chat'),soundPage=panel('Notifications and sounds');
  const muteRow=row(actions,'Mute chat','bell');
  const soundRow=row(actions,'Notifications and sounds','speaker');
  muteRow.hidden=soundRow.hidden=true;
  const stateLabel=el(muteRow,'small','hub-setting-value');
  muteRow.insertBefore(stateLabel,muteRow.children[2]);
  const descriptionText=group?'Silences sounds and new message notices while this chat is open.':'Silences sounds, new message notices and this chat’s contribution to the Social bell badge on this device.';
  el(mutePage,'p','hub-explain',descriptionText+' Unread messages stay in your inbox.');
  const muteStatus=el(mutePage,'p','hub-mute-status');
  muteStatus.setAttribute('role','status');
  const muteList=el(mutePage,'div','hub-rows');
  const alertNote=el(mutePage,'small','');alertNote.setAttribute('role','status');
  const durations=[['Unmute',0],['15 minutes',15],['1 hour',60],['8 hours',480],['24 hours',1440],['Until I turn it back on',-1]];
  for(const [label,minutes] of durations)button(muteList,label,()=>{
    const until=minutes>0?Date.now()+minutes*60000:minutes;
    if(alerts.save({until})){alertNote.textContent='';go();}
    else alertNote.textContent='Could not save to this device.';
  },'hub-choice');
  el(soundPage,'p','hub-explain','For this chat on this device. Notices appear in conversation details. Sound plays while the chat is open if your browser allows it. System push settings are unchanged.');
  const choices=el(soundPage,'div','hub-rows');
  const soundNote=el(soundPage,'small','');soundNote.setAttribute('role','status');
  const prefs=new Map();
  for(const [key,label] of [['notice','New message notices'],['sound','Message sound']]){
    if(key==='sound'&&!window.AudioContext)continue;
    const b=button(choices,label,()=>{
      if(!alerts.save({[key]:b.getAttribute('aria-checked')!=='true'}))soundNote.textContent='Could not save to this device.';
    },'hub-choice');
    b.setAttribute('role','switch');prefs.set(key,b);
  }
  let expiry;
  function alertState(values){
    muteRow.hidden=soundRow.hidden=false;
    clearTimeout(expiry);
    if(values.until>0)expiry=setTimeout(alerts.refresh,Math.max(1,Math.min(86400000,values.until-Date.now()+1)));
    const unmute=muteList.firstElementChild;
    // If the timer expires during keyboard navigation, return to a safe
    // control rather than leaving focus on the document or a new mute.
    if(!values.until&&document.activeElement===unmute)back.focus({preventScroll:true});
    unmute.hidden=!values.until;
    const end=values.until>0?stamp.format(new Date(values.until)):'';
    const status=end?'Muted until '+end:values.until?'Muted until you unmute':'Not muted';
    if(muteStatus.textContent!==status)muteStatus.textContent=status;
    stateLabel.textContent=end?'Until '+end:values.until?'Muted':'';
    for(const [key,b] of prefs)b.setAttribute('aria-checked',String(values[key]));
    soundNote.textContent=values.until?status+'. Your choices resume when the mute ends.':'';
  }
  if(addGroup)button(actions,'Create a group chat',addGroup,'hub-row','group');
  const controls=panel('Actions');
  const members=panel('Members');
  const memberRow=row(actions,'Manage members','group','Members');memberRow.hidden=!group;
  const block=panel('Block a member');
  const blockRow=row(privacy,'Block a member','block');blockRow.hidden=true;
  const showBlock=available=>{
    blockRow.hidden=!available;
    privacy.parentElement.hidden=blockRow.hidden&&leaveRow.hidden;
  };
  const leave=panel('Leave group');
  const leaveRow=row(privacy,'Leave group','leave');leaveRow.hidden=true;
  privacy.parentElement.hidden=true;
  const observe=new MutationObserver(()=>{
    addShortcut.hidden=!addGroup&&!invite.childElementCount;
    inviteRow.hidden=!invite.childElementCount;
    customButton.hidden=!customize.childElementCount;
    nickButton.hidden=!nick.childElementCount;
    leaveRow.hidden=!leave.childElementCount;
    privacy.parentElement.hidden=leaveRow.hidden&&blockRow.hidden;
    more.hidden=!!current||!controls.childElementCount;
  });
  for(const node of [invite,nick,customize,controls,leave])observe.observe(node,{childList:true});
  function people(list,photo){
    roster.replaceChildren();
    const head=el(roster,'div','hub-roster-head');
    el(head,'strong','','Members');
    button(head,'See all',()=>go('Members'),'hub-text');
    const strip=el(roster,'div','hub-strip');
    for(const person of list.slice(0,5)){
      const member=button(strip,person.name,()=>go('Members'),'hub-shortcut','user');
      const circle=member.firstElementChild;
      if(photo?.(circle,person))circle.querySelector('svg')?.remove();
    }
  }
  const description=(item,includeType=true)=>((includeType&&item.attachment&&plainBody(item.body)?'Attachment · ':'')+(plainBody(item.body)||'Attachment')).replace(/\s+/g,' ').slice(0,100);
  const attribution=item=>[item.author,date(item.sentAt)].filter(Boolean).join(' · ');
  let redraw;
  // The broker can upgrade a preview or revoke a blob after the panel opened.
  const attachments=new MutationObserver(entries=>{
    if(!entries.some(e=>e.target.closest?.('.social-dm-media')))return;
    if(sheet.open&&current==='Pinned messages')syncPinPhotos();
    else redraw?.();
  });
  function watchAttachments(){
    const timeline=host.querySelector('.social-thread,.social-group-log');
    if(timeline)attachments.observe(timeline,{childList:true,subtree:true,attributes:true,attributeFilter:['src','data-state']});
  }
  function syncPinPhotos(){local.photos();remote.photos();}
  let history;
  function clearBrowse(){
    history?.dispose();history=null;
    // The conversation owns the URLs. Drop hidden animated thumbnails and
    // resolve them again from the authorized timeline on the next visit.
    if(current==='Pinned messages')for(const img of sheet.querySelectorAll('.hub-pin img'))img.remove();
    attachments.disconnect();redraw=null;searchPage.replaceChildren();gallery.replaceChildren();
  }
  // Reuse the same current server window for group search and link browsing.
  // Only one authorized page is retained. A change of view aborts its request.
  function historyPager(root,resetPage){
    const nav=el(root,'div','hub-history');
    let page,cursor,pending,direction,loading=false,selecting=false,disposed=false,intent=0;
    const active=()=>!disposed&&!signal.aborted&&sheet.open&&nav.isConnected;
    const entries=()=>page?.entries??getRecords();
    const previous=button(nav,'Earlier',()=>read({before:Number(entries().keys().next().value)}),'hub-step','back');
    const home=button(nav,'Current',()=>read(null),'hub-step');
    const next=button(nav,'Newer',()=>read({from:Number([...entries().keys()].at(-1))+1}),'hub-step','next');
    const note=el(root,'small','hub-page-status');
    note.setAttribute('role','status');
    function sync(){
      const range=page??older.bounds();
      const focused=document.activeElement;
      // A refresh must not disable the control under the keyboard user.
      // For an explicit read, prevent repeats without blurring the trigger.
      for(const [step,available] of [[previous,range.earlier],[next,range.newer]]){
        step.disabled=!available;
        if(loading&&available)step.setAttribute('aria-disabled','true');
        else step.removeAttribute('aria-disabled');
      }
      home.disabled=!page&&!loading;
      nav.hidden=!page&&!loading&&!range.earlier&&!range.newer;
      if(nav.contains(focused)&&focused.disabled&&sheet.open){
        const target=[home,direction,previous,next].find(step=>step&&!step.disabled);
        (target||back).focus({preventScroll:true});
      }
      note.hidden=!note.textContent;
    }
    async function read(target,background=false){
      if(!active()||target&&loading)return;
      if(background&&(pending||selecting))return;
      if(!background){
        intent++;
        resetPage?.();
        if(target)direction=target.before===undefined?next:previous;
      }
      pending?.abort();pending=null;
      loading=!!target&&!background;
      if(!target){page=cursor=null;note.textContent='';sheet.scrollTop=0;redraw();return;}
      const request=pending=new AbortController();
      if(!background)note.textContent='Loading messages…';
      sync();
      try{
        const result=await older.page(target,request.signal);
        if(!active()||pending!==request)return;
        if(result.entries.size){
          page=result;cursor=target;note.textContent='';
          if(!background)sheet.scrollTop=0;
        }else{
          page=cursor=null;note.textContent='No more messages available.';
        }
      }catch{
        if(!active()||pending!==request)return;
        page=cursor=null;note.textContent='Messages unavailable. Returned to the current conversation.';
      }finally{
        if(active()&&pending===request){pending=null;loading=false;redraw();}
      }
    }
    async function select(id,button){
      if(selecting||!active())return;
      if(page){
        const expected=page.entries.get(id);
        if(!expected)return;
        pending?.abort();pending=null;selecting=true;
        if(loading){loading=false;note.textContent='';sync();}
        const selection=++intent;
        const valid=()=>active()&&selection===intent&&page?.entries.get(id)===expected&&button.isConnected;
        let found=false;
        try{found=await older.locate(id,valid,expected);}catch{}
        finally{selecting=false;}
        if(!valid())return;
        if(!found){
          page.entries.delete(id);note.textContent='Message changed or unavailable.';redraw();return;
        }
      }
      focusOriginal(id);
    }
    return {entries,sync,select,cancelSelection(){intent++;},recheck(){if(cursor)void read(cursor,true);},
      dispose(){disposed=true;pending?.abort();page=cursor=null;}};
  }
  function focusOriginal(id){
    const record=getRecords().get(id);
    if(!record)return;
    jump(id);record.trigger.focus({preventScroll:true});
  }
  // Remove stale entries before ordering their survivors. Moving a focused
  // card around a deleted sibling would blur it and restart thumbnail loads.
  function reconcile(list,nodes,keys){
    for(const [key,node] of nodes)if(!keys.has(key)){node.remove();nodes.delete(key);}
    let cursor=list.firstChild;
    for(const key of keys){
      const node=nodes.get(key);
      if(cursor===node)cursor=node.nextSibling;
      else list.insertBefore(node,cursor);
    }
  }
  function searchHistory(){
    const toolbar=el(searchPage,'div','hub-search-tools');
    const field=el(toolbar,'label','search social-search-field');
    icon(field,'search');
    const query=el(field,'input','social-search hub-search');
    query.type='search';query.placeholder='Search messages';query.maxLength=128;query.autocomplete='off';
    query.setAttribute('aria-label','Search conversation');query.enterKeyHint='search';
    const tabs=el(toolbar,'div','hub-tabs');
    const summary=el(toolbar,'small','hub-search-summary');
    summary.setAttribute('role','status');
    if(older?.page)history=historyPager(searchPage);
    const list=el(searchPage,'div','hub-results hub-matches');
    const pageSize=30,rows=new Map();
    let filter='All',limit=pageSize;
    const more=button(searchPage,'More results',()=>{
      const index=limit;
      limit+=pageSize;redraw();
      list.children[index]?.focus();
    },'hub-load');
    const reset=()=>{history?.cancelSelection();limit=pageSize;sheet.scrollTop=0;redraw();};
    query.oninput=reset;
    query.onkeydown=event=>{
      if(event.key!=='Enter'||event.isComposing||event.keyCode===229||event.defaultPrevented)return;
      // Let the shared touch Search handler dismiss the keyboard in place.
      if(document.documentElement.dataset.ecInputPointer==='touch')return;
      event.preventDefault();list.firstElementChild?.click();
    };
    for(const name of ['All','From me','From others']){
      const tab=button(tabs,name,()=>{
        filter=name;
        for(const other of tabs.children)other.setAttribute('aria-pressed',String(other===tab));
        reset();
      },'hub-tab');
      tab.setAttribute('aria-pressed',String(filter===name));
    }
    redraw=()=>{
      const match=messageMatcher(query.value);
      const focused=document.activeElement;
      const index=list.contains(focused)?Array.prototype.indexOf.call(list.children,focused):-1;
      let total=0;
      const keep=new Set();
      history?.sync();
      for(const [id,item] of [...(history?.entries()??getRecords())].reverse()){
        const mine=item.mine??(group?item.row.dataset.mine==='true':item.row.dataset.sender==='self');
        if(filter!=='All'&&mine!==(filter==='From me'))continue;
        const snippet=match(plainBody(item.body),total<limit);
        if(!snippet)continue;
        total++;
        if(total>limit)continue;
        keep.add(id);
        let row=rows.get(id);
        if(!row){
          row=button(list,'',()=>{
            if(history)void history.select(id,row);
            else focusOriginal(id);
          },'hub-result');
          el(row,'small','');rows.set(id,row);
        }
        const caption=row.firstElementChild;
        const {before,match:hit,after}=snippet;
        if(caption.textContent!==before+hit+after||caption.querySelector('mark')?.textContent!==(hit||undefined)){
          caption.textContent=before;
          if(hit)el(caption,'mark','',hit);
          if(after)caption.append(after);
        }
        const info=[item.author,date(item.sentAt)].filter(Boolean).join(' · ');
        if(row.lastChild.textContent!==info)row.lastChild.textContent=info;
      }
      reconcile(list,rows,keep);
      more.hidden=total<=limit;
      if(sheet.open&&((index>=0&&document.activeElement!==focused)||(focused===more&&more.hidden))){
        // Keep keyboard navigation in the results without reopening the software keyboard.
        const neighbor=list.children[Math.min(index<0?limit-1:index,keep.size-1)];
        const target=index>=0&&focused.isConnected?focused:neighbor||tabs.querySelector('[aria-pressed=true]');
        target.focus({preventScroll:true});
      }
      const status=(total===0?'No matches':total+' '+(total===1?'match':'matches'))+' in loaded messages';
      if(summary.textContent!==status)summary.textContent=status;
    };
    redraw();
  }
  function browseGallery(root){
    let category=group?'Links':'Media';
    const tabs=el(root,'div','hub-tabs');
    tabs.hidden=group;
    for(const key of group?[]:['Media','Links','Files']){
      const tab=button(tabs,key,()=>{
        category=key;
        for(const node of tabs.children)node.setAttribute('aria-pressed',String(tab===node));
        redraw();
      },'hub-tab');
      tab.setAttribute('aria-pressed',String(key===category));
    }
    const batch=30;
    let limit=batch;
    if(older?.page)history=historyPager(root,()=>{limit=batch;});
    watchAttachments();
    const list=el(root,'div','hub-results');
    const tiles=new Map(),cards=new Map();
    // Do not build every card or start every local artwork decode on open.
    // Focus the first new source action, never an external destination.
    const more=button(root,'More links',()=>{
      const start=limit;
      limit+=batch;
      linkList(start);
    },'hub-load');
    function linkList(start){
      const focused=document.activeElement;
      const row=list.contains(focused)?focused.closest('.hub-source'):null;
      const index=row?Array.prototype.indexOf.call(list.children,row):-1;
      const keep=new Set();
      let hasMore=false;
      messages:for(const [id,item] of [...(history?.entries()??getRecords())].reverse()){
        for(const url of links(plainBody(item.body))){
          if(keep.size===limit){hasMore=true;break messages;}
          const key=JSON.stringify([id,url]);
          keep.add(key);
          let card=cards.get(key);
          if(!card){
            card=el(list,'div','hub-source');
            addLinkCard(card,url);
            const source=button(card,'',()=>{
              if(history)void history.select(id,source);
              else focusOriginal(id);
            },'hub-origin','next');
            cards.set(key,card);
          }
          const label=card.querySelector('.hub-label');
          const text=[item.author,date(item.sentAt),'View message'].filter(Boolean).join(' · ');
          if(label.textContent!==text)label.textContent=text;
        }
      }
      reconcile(list,cards,keep);
      if(more.hidden===hasMore)more.hidden=!hasMore;
      if(start!==undefined){
        const first=list.children[start];
        first?.querySelector('.hub-origin')?.focus({preventScroll:true});
        first?.scrollIntoView({block:'nearest'});
      }else if(focused===more&&!hasMore&&sheet.open){
        const last=list.children[keep.size-1]?.querySelector('.hub-origin');
        (last||(group?back:tabs.querySelector('[aria-pressed=true]'))).focus({preventScroll:true});
      }
      if(index>=0&&sheet.open&&document.activeElement!==focused){
        // Never redirect keyboard activation to an unrelated external URL.
        const adjacent=list.children[Math.min(index,keep.size-1)]?.querySelector('.hub-origin');
        const fallback=group?back:tabs.querySelector('[aria-pressed=true]');
        (focused.isConnected?focused:adjacent||fallback).focus({preventScroll:true});
      }
      const empty=list.querySelector('.hub-empty');
      if(keep.size)empty?.remove();
      else if(!empty)el(list,'p','hub-empty','No links in loaded messages');
    }
    // Keep both views keyed by message. A grant update should affect only
    // its own thumbnail, even when the focused row is further down the list.
    function attachmentsView(files){
      const focused=document.activeElement;
      const index=list.contains(focused)?Array.prototype.indexOf.call(list.children,focused):-1;
      // Match the thumbnail to the live grant-bearing image, never to a saved URL.
      const current=new Set();
      for(const [id,item] of [...getRecords()].reverse()){
        const frame=item.trigger.querySelector('.social-dm-media');
        const img=frame?.querySelector('img');
        if(!img?.src&&frame?.dataset.state!=='loading')continue;
        current.add(id);
        let tile=tiles.get(id);
        if(!tile){
          tile=button(list,'',files?()=>focusOriginal(id):event=>{
            const source=getRecords().get(id)?.trigger.querySelector('.social-dm-media img');
            if(source?.src)expand(source,event.currentTarget.querySelector('img'));
          },files?'hub-result hub-file':'hub-result hub-tile');
          if(files)el(tile,'small','');
          tile.dataset.mediaId=id;
          tiles.set(id,tile);
        }
        const caption=tile.querySelector('.hub-label');
        const gif=frame.dataset.kind==='gif';
        const loading=!img?.src;
        const type=gif?'GIF':'Photo';
        const label=loading?'Loading…':files?description(item,false):gif?'GIF':'';
        if(files){
          const detail=[type,attribution(item)].filter(Boolean).join(' · ');
          if(tile.lastChild.textContent!==detail)tile.lastChild.textContent=detail;
        }
        if(caption.textContent!==label)caption.textContent=label;
        if(tile.disabled!==loading)tile.disabled=loading;
        const name=[type,description(item,false),attribution(item),loading?'Loading':files?'View message':''].filter(Boolean).join(' · ');
        if(tile.getAttribute('aria-label')!==name)tile.setAttribute('aria-label',name);
        const thumb=tile.querySelector('img');
        if(!img?.src){thumb?.remove();continue;}
        if(thumb?.src!==img.src){
          const next=thumb||document.createElement('img');
          next.alt='';next.loading='lazy';next.decoding='async';next.draggable=false;next.src=img.src;
          if(!thumb)tile.prepend(next);
        }
      }
      reconcile(list,tiles,current);
      if(!tiles.size&&!list.firstChild)el(list,'p','hub-empty','No '+category.toLowerCase()+' in loaded messages');
      if(tiles.size)list.querySelector('.hub-empty')?.remove();
      if(index>=0&&sheet.open&&(document.activeElement!==focused||focused.disabled)){
        const available=list.querySelectorAll('button:enabled');
        const fallback=available[Math.min(index,available.length-1)]||tabs.querySelector('[aria-pressed=true]');
        (focused.isConnected&&!focused.disabled?focused:fallback)?.focus({preventScroll:true});
      }
    }
    let showing;
    redraw=()=>{
      history?.sync();
      if(showing!==category){
        showing=category;limit=batch;more.hidden=true;
        tiles.clear();cards.clear();list.replaceChildren();
        list.className='hub-results '+(category==='Links'?'hub-links':category==='Media'?'hub-media-grid':'hub-files');
      }
      if(category==='Links')linkList();
      else attachmentsView(category==='Files');
    };
    redraw();
  }
  function browse(label){
    clearBrowse();
    const search=label==='Search conversation',root=search?searchPage:gallery;
    if(search)searchHistory();
    else browseGallery(root);
    if(typeof older==='function'&&!history){
      const load=button(root,'Load earlier messages',async()=>{
        load.disabled=true;load.textContent='Loading…';
        try{
          const again=await older();load.hidden=!again;load.textContent='Load earlier messages';redraw?.();
        }catch{load.textContent='Unable to load · Retry';}
        finally{load.disabled=false;}
      },'hub-load');
      load.hidden=!older.available();
    }
  }
  const banner=button(host.querySelector('.social-header'),'Pinned messages',()=>open(true),'hub-banner','pin');
  banner.hidden=true;
  const enabled=sharedPinsReleased&&typeof request==='function';
  const pinNote=el(panel('Pinned messages'),'small','hub-page-status');
  pinNote.setAttribute('role','status');pinNote.hidden=true;
  let lookup=0;
  function cancelLookup(){lookup++;pinNote.hidden=true;pinNote.textContent='';}
  async function openOriginal(id,allowed){
    const requestNo=++lookup;
    const active=()=>!signal.aborted&&requestNo===lookup&&sheet.open&&current==='Pinned messages'&&allowed();
    if(!active())return;
    pinNote.hidden=false;pinNote.textContent='Finding message…';
    try{
      if(!getRecords().has(id)&&older?.locate)await older.locate(id,active);
      else if(typeof older==='function'){
        while(active()&&!getRecords().has(id)&&older.available()){
          if(!await older())break;
        }
      }
      if(!active())return;
      if(getRecords().has(id)){focusOriginal(id);return;}
      pinNote.textContent='Original unavailable';
    }catch{if(active())pinNote.textContent='Unable to open this message. Try again.';}
    finally{if(requestNo===lookup&&!active())cancelLookup();}
  }
  // Keep the two collections separate even if the same message is in both.
  // Local pins store identifiers only. Their contents come from the current
  // conversation window and disappear when that window is no longer available.
  function pinHistory(parent,personal,remove){
    const rows=new Map();
    const heading=el(parent,'h3','','Shared pins');
    const scope=personal?el(parent,'small','hub-scope'):null;
    const list=el(parent,'div','hub-rows');
    const empty=el(parent,'small','hub-empty',personal?'Touch and hold a message to pin it here.':'No shared pins');
    function photos(){
      for(const [id,line] of rows){
        const preview=line.firstElementChild;
        const src=preview.hasAttribute('data-media')&&getRecords().get(id)?.trigger.querySelector('.social-dm-media img')?.src;
        const thumb=preview.querySelector('img');
        if(!src)thumb?.remove();
        else if(src!==thumb?.src){
          const img=thumb||document.createElement('img');img.alt='Attachment';img.src=src;
          if(!thumb)preview.prepend(img);
        }
      }
    }
    function render(items,persistent){
      if(personal){
        const title='Personal pins · '+items.length;
        if(heading.textContent!==title)heading.textContent=title;
        const note=persistent?'Only on this device':'This conversation session only';
        if(scope.textContent!==note)scope.textContent=note;
      }
      const focused=document.activeElement;
      const row=focused?.closest('.hub-pin');
      const index=row&&list.contains(row)?Array.prototype.indexOf.call(list.children,row):-1;
      const visible=new Set(items.map(item=>item.target));
      for(const [id,line] of rows){
        if(!visible.has(id)){line.remove();rows.delete(id);}
      }
      items.forEach((item,i)=>{
        const id=item.target;
        let line=rows.get(id);
        if(!line){
          line=el(list,'div','hub-pin');
          const preview=button(line,'',()=>openOriginal(id,()=>rows.get(id)===line),'hub-result');
          el(preview,'small','');
          button(line,personal?'Unpin':'Unpin for everyone',()=>remove(id),'hub-text');
          rows.set(id,line);
        }
        const preview=line.firstElementChild;
        const label=preview.querySelector('.hub-label'),meta=preview.querySelector('small');
        const text=personal?item.label:description(item,false);
        const by=attribution(item);
        if(label.textContent!==text)label.textContent=text;
        if(meta.textContent!==by)meta.textContent=by;
        const hideMeta=!by;
        if(meta.hidden!==hideMeta)meta.hidden=hideMeta;
        preview.toggleAttribute('data-media',!!item.attachment);
        if(list.children[i]!==line)list.insertBefore(line,list.children[i]);
      });
      const hasPins=items.length>0;
      if(empty.hidden!==hasPins)empty.hidden=hasPins;
      if(index!==-1&&focused!==document.activeElement&&sheet.open&&current==='Pinned messages'){
        const adjacent=list.children[Math.min(index,items.length-1)];
        const replacement=focused.classList.contains('hub-text')?adjacent?.lastElementChild:adjacent?.firstElementChild;
        (focused.isConnected?focused:replacement||back).focus({preventScroll:true});
      }
      if(sheet.open&&current==='Pinned messages')photos();
    }
    function busy(id,pending){
      const control=rows.get(id)?.lastElementChild;
      if(!control)return;
      if(pending)control.setAttribute('aria-disabled','true');
      else control.removeAttribute('aria-disabled');
    }
    function focusPreview(id){
      const preview=rows.get(id)?.firstElementChild;
      if(!preview)return;
      preview.focus({preventScroll:true});
      preview.scrollIntoView({block:'nearest'});
    }
    return {render,photos,empty,busy,focusPreview};
  }
  const personalPanel=el(panel('Pinned messages'),'section','hub-personal');
  const local=pinHistory(personalPanel,true,unpin);
  const pinError=el(personalPanel,'small','');
  pinError.setAttribute('role','status');
  personalPanel.querySelector('.hub-scope').after(pinError);
  local.render([],false);
  const remote=pinHistory(sharedPanel,false,id=>set(id,false));
  const moreButton=button(sharedPanel,'More pins',()=>refresh(true),'hub-load');
  const retry=button(sharedPanel,'Retry shared pins',()=>{
    if(sharedPanel.hasAttribute('aria-busy'))return;
    remote.empty.textContent='Loading shared pins…';
    void refresh();
  },'hub-load');
  sharedPanel.hidden=!enabled;
  moreButton.hidden=retry.hidden=true;
  remote.empty.setAttribute('role','status');
  remote.empty.textContent='Loading shared pins…';
  let morePins=false,pendingLimit=0;
  const writing=new Set();
  function clear(writeFailed=false){
    const wasLoading=moreButton===document.activeElement;
    serial++;pendingLimit=0;loaded=false;shared=[];banner.hidden=true;
    banner.querySelector('.hub-label').textContent='Pinned messages';
    sharedPanel.removeAttribute('aria-busy');
    remote.render([]);pinMenu?.();
    moreButton.hidden=true;retry.hidden=false;
    remote.empty.textContent=writeFailed?'Pin change unconfirmed':'Shared pins unavailable';
    if(wasLoading&&sheet.open)retry.focus({preventScroll:true});
    // A late failed write must never reopen a dismissed sheet or replay
    // the mutation. Only an explicit tap opens history for revalidation.
    if(writeFailed&&!sheet.open){
      banner.querySelector('.hub-label').textContent='Pin change unconfirmed · Check pins';
      banner.hidden=false;
    }
  }
  function paint(continuation){
    banner.hidden=!shared.length;
    const first=shared[0];
    banner.querySelector('.hub-label').textContent=first?'Pinned · '+description(first):'Pinned messages';
    remote.render(shared);pinMenu?.();
    remote.empty.textContent='No shared pins';
    if(continuation)remote.focusPreview(continuation);
    if((retry===document.activeElement||(!morePins&&moreButton===document.activeElement))&&sheet.open)
      back.focus({preventScroll:true});
    moreButton.hidden=!morePins;retry.hidden=true;
  }
  async function readPinPage(offset){
    const data=await request('pins.read',{kind:group?'group':'direct',thread,offset});
    if(!Array.isArray(data)||data.length>41)throw Error();
    for(const r of data){
      if(typeof r.body!=='string'||typeof r.target!=='string'||!Number.isFinite(Date.parse(r.sent_at)))throw Error();
    }
    return data;
  }
  // The visible history is only a prefix. Resolve older targets for the
  // open menu without expanding history or adding pages to every poll.
  let pinMenu;
  function pinOption(menu,id){
    let version=0;
    const control=button(menu,'',null,'hub-share-pin');
    const label=control.querySelector('.hub-label');
    const current=()=>pinMenu===sync&&menu.contains(control)&&!signal.aborted&&loaded;
    function offer(pinned){
      const text=pinned?'Unpin for everyone':'Pin for everyone';
      if(label.textContent!==text)label.textContent=text;
      control.disabled=false;
      control.onclick=()=>{
        if(!current()||!menu.open)return;
        menu.close();void set(id,!pinned);
      };
    }
    async function check(offset){
      const seq=++version;
      control.disabled=true;
      label.textContent='Checking shared pins…';
      try{
        // Bound each lookup even for a very long history.
        for(let i=0;i<3;i++){
          const data=await readPinPage(offset);
          if(!current()||seq!==version||!menu.open)return;
          if(data.some(row=>row.target===id))return offer(true);
          if(data.length<=40)return offer(false);
          offset+=40;
        }
        label.textContent='Check older pins';
        control.disabled=false;
        control.onclick=()=>{if(current()&&menu.open)void check(offset);};
      }catch{
        if(current()&&seq===version&&menu.open)clear();
      }
    }
    function sync(){
      version++;
      if(!current()){control.remove();return;}
      const pinned=shared.some(row=>row.target===id);
      if(pinned||!morePins)offer(pinned);
      else void check(shared.length);
    }
    pinMenu=sync;
    menu.addEventListener('close',()=>{if(pinMenu===sync&&!menu.open)pinMenu=null;},{once:true});
    sync();
  }
  async function refresh(append=false){
    if(!enabled||!thread||signal.aborted||(append&&pendingLimit))return;
    const seq=++serial;
    if(append||!loaded)sharedPanel.setAttribute('aria-busy','true');
    try{
      // Revalidate every visible page, including older permissions and edits.
      // Keep the existing DOM and focus when polling an unchanged history.
      // A newer poll supersedes the response, but inherits the user's
      // requested page depth. Repeated taps still request just one more page.
      if(append){
        pendingLimit=shared.length+40;
        // A tap on WebKit need not focus a button. Retain the paging
        // intent only while the reader stays on this control.
        moreButton.focus({preventScroll:true});
      }
      const limit=Math.max(40,shared.length,pendingLimit);
      const fresh=[];
      let more,expected,restarted=false;
      do{
        const data=await readPinPage(fresh.length);
        if(seq!==serial||signal.aborted)return;
        // Row 41 is also the next page's first row. A concurrent unpin
        // can otherwise leave a removed preview and skip a surviving pin.
        if(expected!==undefined&&data[0]?.target!==expected){
          if(restarted)throw Error();
          restarted=true;
          fresh.length=0;expected=undefined;more=true;
          continue;
        }
        expected=data[40]?.target;
        for(const r of data.slice(0,40)){
          fresh.push({target:r.target,attachment:r.attachment===true,author:r.author===viewer?'You':names.get(r.author)||'Member',sentAt:r.sent_at,body:r.body});
        }
        more=data.length>40;
      }while(more&&fresh.length<limit);
      if(new Set(fresh.map(r=>r.target)).size!==fresh.length)throw Error();
      let continuation;
      if(pendingLimit&&sheet.open&&current==='Pinned messages'&&document.activeElement===moreButton){
        const last=shared.at(-1)?.target;
        const boundary=fresh.findIndex(item=>item.target===last);
        const next=boundary<0?shared.length:boundary+1;
        continuation=fresh[Math.min(next,fresh.length-1)]?.target;
      }
      pendingLimit=0;
      if(loaded&&more===morePins&&JSON.stringify(shared)===JSON.stringify(fresh))return;
      morePins=more;shared=fresh;loaded=true;paint(continuation);
    }catch{if(seq===serial)clear();}
    finally{if(seq===serial)sharedPanel.removeAttribute('aria-busy');}
  }
  async function set(target,pinned){
    if(!enabled||!loaded||!thread||signal.aborted||writing.has(target))return;
    writing.add(target);remote.busy(target,true);
    try{
      await request('pins.set',{kind:group?'group':'direct',thread,target,pinned});
      if(thread&&!signal.aborted)await refresh();
    }catch{if(thread&&!signal.aborted)clear(true);}
    finally{writing.delete(target);remote.busy(target,false);}
  }
  function open(history=false){
    if(!sheet.open)sheet.showModal();
    go(history?'Pinned messages':'');if(!history)sheet.scrollTop=0;
  }
  function identify(id,key,labels){
    viewer=id;thread=key;names=labels;void refresh();
  }
  function messageExcerpt(parent,value,action){
    const card=el(parent,'div','hub-excerpt');
    const toggle=button(card,'Show full message',()=>{
      const expanded=preview.classList.toggle('is-expanded');
      toggle.setAttribute('aria-expanded',String(expanded));
      toggle.querySelector('.hub-label').textContent=expanded?'Show less':'Show full message';
    },'hub-text hub-expand');
    toggle.setAttribute('aria-expanded','false');
    toggle.hidden=true;
    const preview=el(card,'p','hub-preview',value);
    const measure=()=>{
      if(!preview.classList.contains('is-expanded'))toggle.hidden=preview.scrollHeight<=preview.clientHeight+1;
    };
    action.observer=new ResizeObserver(measure);
    action.observer.observe(preview);
    return preview;
  }
  const forward=panel('Forward text');
  let source;
  function clearForward(){source?.observer?.disconnect();source=null;forward.replaceChildren();}
  async function chooseRecipient(id,item){
    source={item,id};
    const value=plainBody(item.body);
    const preview=messageExcerpt(forward,value,source);
    const status=el(forward,'p','','Loading friends…');status.setAttribute('role','status');
    sheet.showModal();go('Forward text');
    const valid=()=>!signal.aborted&&sheet.open&&source?.item===item&&forward.contains(preview)&&getRecords().get(id)?.body===item.body;
    try{
      const recipients=await forwarding.friends();
      if(!valid())return;
      if(!recipients.length){status.textContent='No eligible friends';return;}
      const select=el(forward,'select','hub-recipient');select.setAttribute('aria-label','Send to');
      el(select,'option','','Choose a friend').value='';
      // Legacy lists can omit handles. Never offer indistinguishable destinations.
      const labels=recipients.map(friend=>{
        const name=friend.name.replace(/[\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,'').replace(/\s+/g,' ').trim();
        return friend.handle?'@'+friend.handle+' · '+name:name;
      });
      const keys=labels.map(label=>label.normalize('NFKC').replace(/[\u200c\u200d]/g,'').toLowerCase());
      const unique=new Set(),ambiguous=new Set();
      for(const label of keys){
        if(unique.has(label))ambiguous.add(label);
        unique.add(label);
      }
      recipients.forEach((friend,i)=>{
        const option=el(select,'option','',labels[i]);
        option.disabled=!keys[i]||ambiguous.has(keys[i]);
        option.value=friend.id;
      });
      status.textContent=ambiguous.size?'Matching names without a unique username are unavailable.':'Only the message text will be sent.';
      const key=crypto.randomUUID();
      const chosen=()=>select.value&&!select.selectedOptions[0]?.disabled;
      const send=button(forward,'Send to friend',async()=>{
        if(send.disabled||!chosen()||!valid())return;
        send.disabled=select.disabled=true;
        status.textContent='Sending…';
        try{
          await forwarding.send(select.value,value,key,signal);
          if(valid()){send.remove();status.textContent='Sent';}
        }catch{
          if(valid()){status.textContent='Delivery unconfirmed';send.textContent='Retry';send.disabled=false;}
        }
      },'hub-load hub-send');
      send.disabled=true;
      select.onchange=()=>{send.disabled=!chosen();};
    }catch{
      if(!valid())return;
      status.textContent='Could not load friends.';
      button(forward,'Retry',()=>{
        if(!valid())return;
        clearForward();
        void chooseRecipient(id,item);
      },'hub-load');
    }
  }
  let revision;
  function clearRevision(){
    revision?.observer?.disconnect();
    revision?.page.replaceChildren();
    revision=null;
  }
  function changeText(menu,id,item,remove){
    if(signal.aborted||getRecords().get(id)?.body!==item.body)return;
    menu.close();clearRevision();
    const label=remove?'Remove message':'Edit message';
    const page=panel(label),value=plainBody(item.body);
    const prefix=item.body.slice(0,item.body.length-value.length);
    const active=revision={page,id,expected:item.body};
    let field;
    if(remove){
      el(page,'p','','Remove this message for everyone? This cannot be undone.');
      messageExcerpt(page,value,active);
    }else{
      field=el(page,'textarea','hub-editor');
      field.setAttribute('aria-label','Message text');
      field.rows=4;field.maxLength=2000-prefix.length;field.value=value;
    }
    const note=el(page,'p','hub-change-note');note.setAttribute('role','status');
    const edited=()=>{
      const text=field.value.trim();
      return text.length>0&&text!==value.trim();
    };
    const submit=button(page,remove?'Remove for everyone':'Save changes',async()=>{
      if(revision!==active||submit.disabled||signal.aborted)return;
      const body=remove?null:prefix+field.value.trim();
      if(!remove&&!edited()){
        note.textContent='Enter new message text.';return;
      }
      const payload={kind:group?'group':'direct',thread,target:id,expected:item.body};
      if(!remove)payload.body=body;
      submit.disabled=true;
      if(field)field.disabled=true;
      try{
        await request(remove?'text.remove':'text.edit',payload);
        if(!signal.aborted)await reload();
        if(active===revision&&sheet.open)sheet.close();
      }catch{
        if(active!==revision||signal.aborted)return;
        note.textContent='Change unconfirmed. Check the latest message before retrying.';
        submit.disabled=false;
        if(field)field.disabled=false;
      }
    },remove?'hub-load hub-remove':'hub-load hub-send');
    if(field){
      submit.disabled=!edited();
      field.oninput=()=>{submit.disabled=!edited();};
    }
    button(page,'Cancel',()=>sheet.close(),'hub-text');
    sheet.showModal();go(label);field?.focus({preventScroll:true});
  }
  function options(menu,id){
    const item=getRecords().get(id);
    const text=plainBody(item?.body);
    if(textChangesReleased&&item?.editable&&thread&&text.trim()&&typeof request==='function'){
      button(menu,'Edit',()=>changeText(menu,id,item,false),'hub-edit');
      button(menu,'Remove',()=>changeText(menu,id,item,true),'hub-remove');
    }
    if(forwarding&&text.trim()&&text.length<=2000&&plainBody(text)===text)
      button(menu,'Forward text',()=>{
        if(getRecords().get(id)?.body!==item.body)return;
        menu.close();clearForward();void chooseRecipient(id,item);
      },'hub-forward');
    if(!loaded)return;
    pinOption(menu,id);
  }
  function dispose(){clearTimeout(expiry);thread=null;serial++;avatarChanges.disconnect();observe.disconnect();banner.remove();clearRevision();clearForward();clear();clearBrowse();}
  return {recheckHistory:()=>history?.recheck(),alertState,dispose,block,showBlock,open,identify,options,refresh,people,controls,invite,customize,nickname,leave,members,
    pinError,personalPins:local.render,setName(value){
      identity.textContent=value;
      subtitle.textContent=value===name?(group?'Group chat':'Direct message'):name;
    },
    update:()=>{
      if(revision&&getRecords().get(revision.id)?.body!==revision.expected){clearRevision();sheet.close();}
      if(source&&getRecords().get(source.id)?.body!==source.item.body){clearForward();sheet.close();}
      if(sheet.open&&current==='Pinned messages')syncPinPhotos();
      if(sheet.open)redraw?.();
    }};
}
