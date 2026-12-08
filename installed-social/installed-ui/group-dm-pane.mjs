// Inert candidate. Called only by a verified installed Social capability.
// Uses the parent's account lifetime and never reads profiles or local media.
export function mountGroupDmPane(root,{api,viewer,friendChoices=[],signal,makeId=()=>crypto.randomUUID(),enabled=false,refreshMs=4000}={}){
  if(enabled!==true||signal?.aborted)return null;
  if(!api||typeof viewer!=='string')throw TypeError('A verified group session is required.');
  const doc=root.ownerDocument, life=new AbortController();
  let view=new AbortController(), selected=null, activeOwner=null, lastSend=null;
  const drafts=new Map();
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
  const form=(parent,label,work,abort)=>{
    const f=node('form',parent), submit=node('button',f,label);submit.type='submit';
    f.addEventListener('submit',async event=>{
      event.preventDefault();if(submit.disabled||abort.aborted)return;
      submit.disabled=true;status('');
      try{await work();}catch(e){if(!abort.aborted)report(e);}
      finally{submit.disabled=false;}
    },{signal:abort});return {f,submit};
  };
  const status=value=>{if(!lost()&&msg)msg.textContent=value;};
  const report=e=>status(e?.status===403||e?.status===404?'This group is no longer available.':'Couldn’t complete that. Try again.');
  const close=()=>{view.abort();life.abort();root.replaceChildren();signal?.removeEventListener('abort',close);};
  signal?.addEventListener('abort',close,{once:true});

  async function showList(){
    if(lost())return;
    view.abort(); view=new AbortController(); const {signal:at}=view;
    selected=null;activeOwner=null;lastSend=null;
    root.replaceChildren(); node('h2',root,'Group chats');
    panel=node('div',root);msg=node('p',root);msg.setAttribute('role','status');
    try{
      const [groups,invites]=await Promise.all([api.list({signal:at}),api.pending({signal:at})]);
      if(at.aborted||lost())return;
      const newGroup=node('details',panel);node('summary',newGroup,'New group chat');
      const choices=friendChoices.filter(p=>p?.id!==viewer&&typeof p?.name==='string');
      const {f,submit}=form(newGroup,'Create group',async()=>{
        const peers=[...groupPicks.querySelectorAll('input[type="checkbox"]:checked')].map(box=>box.value);
        if(peers.length>15){status('Choose up to 15 friends.');return;}
        const key=await api.create(title.value,{signal:at,peers});
        if(!at.aborted){
          await showThread({id:key,title:title.value.trim(),owner:viewer});
          if(peers.length&&selected===key)status(peers.length===1?'1 invitation sent.':peers.length+' invitations sent.');
        }
      },at);
      const title=labelInput(f,'Group name','input',80);
      const groupPicks=node('fieldset',f);node('legend',groupPicks,'Friends to invite');
      if(!choices.length)node('p',groupPicks,'No eligible friends to invite yet.');
      for(const person of choices){
        const label=node('label',groupPicks);
        const cb=node('input',label);cb.type='checkbox';cb.value=person.id;
        node('span',label,person.name);
      }
      f.append(submit);
      const list=node('ul',panel);
      for(const g of groups)button(node('li',list),g.title+(g.unread?' · '+g.unread+' unread':''),()=>showThread(g),at);
      if(!groups.length)node('p',panel,'No group chats yet.');
      if(invites.length){
        node('h3',panel,'Invitations');
        for(const invite of invites){
          const card=node('article',panel);
          node('h4',card,invite.title||'Group invitation');
          if(invite.inviterName)node('p',card,'Invited by '+invite.inviterName);
          button(card,'Accept invitation',async b=>{
          b.disabled=true;
          try{await api.accept(invite.id,{signal:at});if(!at.aborted)await showList();}
          catch(e){if(!at.aborted)report(e);}finally{b.disabled=false;}
          },at);
        }
      }
    }catch(e){if(!at.aborted)report(e);}
  }

  async function showThread(g){
    if(lost())return;
    view.abort();view=new AbortController();const {signal:at}=view;
    selected=g.id;activeOwner=g.owner;lastSend=null;
    root.replaceChildren();
    button(root,'All group chats',showList,at);
    node('h2',root,g.title);
    msg=node('p',root);msg.setAttribute('role','status');
    const logViewport=node('div',root);logViewport.className='social-group-log';logViewport.tabIndex=0;
    const messages=node('ol',logViewport);messages.setAttribute('aria-label','Group messages');
    let marked=0,marking=false,from=g.firstUnread??undefined,firstRender=true,more=false;
    let seen=0,reading=false;
    function observeVisible(){
      if(!reading||at.aborted||doc.visibilityState==='hidden')return;
      const box=logViewport.getBoundingClientRect();
      for(const row of messages.children){
        const position=Number(row.dataset.seq);
        if(position<=seen)continue;
        const bounds=row.getBoundingClientRect();
        // A jump past an unread row cannot move the cumulative cursor.
        if(bounds.bottom>box.bottom+1||bounds.bottom<=box.top)break;
        seen=position;
      }
      void acknowledge(seen);
      next.hidden=!(from!==undefined&&more&&seen>=previousNewest);
    }
    const readIntent=()=>{reading=true;observeVisible();};
    for(const event of ['touchstart','wheel','keydown','pointerdown'])
      logViewport.addEventListener(event,readIntent,{signal:at,passive:true});
    logViewport.addEventListener('scroll',observeVisible,{signal:at,passive:true});
    async function acknowledge(position){
      if(!api.mark||at.aborted||doc.visibilityState==='hidden'||marking||position<=marked)return;
      marking=true;
      try{await api.mark(g.id,position,{signal:at});marked=position;}
      catch{/* The next foreground refresh can retry the cursor. */}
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
    let timer,revision=0,readInFlight,previousNewest=0;
    at.addEventListener('abort',()=>env.clearInterval(timer),{once:true});
    try{
      const members=await api.members(g.id,{signal:at});
      if(at.aborted)return;
      const names=new Map(members.map(m=>[m.id,m.name]));
      if(!names.has(viewer))throw Object.assign(new Error('Not a member'),{status:403});
      const render=page=>{
        if(at.aborted)return;
        const following=from===undefined&&logViewport.scrollHeight-logViewport.clientHeight-logViewport.scrollTop<28;
        const top=logViewport.getBoundingClientRect().top;
        const anchor=!following&&[...messages.children].find(row=>row.getBoundingClientRect().bottom>top);
        const y=anchor?anchor.getBoundingClientRect().top:0;
        const kept=new Set(page.messages.map(entry=>entry.seq));
        for(const [seq,row] of rowsBySeq)if(!kept.has(seq)){row.remove();rowsBySeq.delete(seq);}
        let cursor=messages.firstChild;
        for(const entry of page.messages){
          let row=rowsBySeq.get(entry.seq);
          if(!row){
            row=doc.createElement('li');row.dataset.mine=String(entry.author===viewer);row.dataset.seq=String(entry.seq);
            node('strong',row,entry.author===null?'Deleted player':names.get(entry.author)||'Group member');
            const p=node('p',row,entry.body);p.style.whiteSpace='pre-wrap';p.style.overflowWrap='anywhere';
            if(entry.author!==viewer&&api.report){
              const options=node('details',row);
              node('summary',options,'Message options');
              const {f,submit}=form(options,'Submit report',async()=>{
                await api.report(g.id,entry.seq,reason.value,{signal:at});
                if(!at.aborted){options.open=false;status('Report submitted.');}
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
                  if(!at.aborted)status('Player blocked in group chats.');
                }catch(e){if(!at.aborted)report(e);}finally{b.disabled=false;}
              },at);
            }
            rowsBySeq.set(entry.seq,row);
          }
          if(row===cursor)cursor=cursor.nextSibling;
          else messages.insertBefore(row,cursor);
        }
        const latest=page.messages.at(-1)?.seq??0;
        if(firstRender){
          logViewport.scrollTop=from===undefined?logViewport.scrollHeight:0;
          firstRender=false;
        }else if(following){logViewport.scrollTop=logViewport.scrollHeight;jump.hidden=true;}
        else{
          if(anchor?.isConnected)logViewport.scrollTop+=anchor.getBoundingClientRect().top-y;
          if(from===undefined&&latest>previousNewest)jump.hidden=false;
        }
        previousNewest=latest;
        more=page.more;
        next.hidden=!(from!==undefined&&more&&seen>=latest&&latest>0);
      };
      refreshThread=async({force=false}={})=>{
        if(at.aborted)return;
        if(readInFlight&&!force)return readInFlight;
        const requestNo=++revision;
        const request=(async()=>{
          try{
            const page=await api.read(g.id,{signal:at,from});
            if(requestNo===revision)render(page);
          }catch(e){
            if(at.aborted||requestNo!==revision)return;
            if(e.status===401||e.status===403||e.status===404){await showList();status('This group is no longer available.');return;}
            throw e;
          }
        })();
        readInFlight=request;
        try{await request;}finally{if(readInFlight===request)readInFlight=null;}
      };
      await refreshThread();if(at.aborted)return;
      timer=env.setInterval(()=>{
        if(at.aborted||doc.visibilityState==='hidden'||env.navigator.onLine===false)return;
        void refreshThread().catch(()=>{});
      },Math.max(3000,refreshMs));
      const {f,submit}=form(root,'Send',async()=>{
        const body=draft.value.trim();if(!body)return;
        if(lastSend&&lastSend.body!==body){status('Retry the original message before sending a different one.');return;}
        const send=lastSend??={id:makeId(),body};draft.readOnly=true;
        try{await api.send(g.id,send.id,send.body,{signal:at});}
        catch(e){if(!at.aborted)draft.readOnly=false;throw e;}
        if(at.aborted)return;
        lastSend=null;drafts.delete(g.id);draft.value='';draft.readOnly=false;await refreshThread({force:true});
      },at);
      const draft=labelInput(f,'Message','textarea',2000);
      draft.value=drafts.get(g.id)||'';
      draft.addEventListener('input',()=>drafts.set(g.id,draft.value),{signal:at});
      f.append(submit);
      if(activeOwner===viewer){
        const choices=friendChoices.filter(person=>!names.has(person.id));
        if(choices.length){
          const {f:inviteForm,submit:inviteSubmit}=form(root,'Send invitation',async()=>{
            await api.invite(g.id,select.value,{signal:at});status('Invitation sent.');
          },at);
          const label=node('label',inviteForm,'Invite a friend ');
          const select=node('select',label);for(const p of choices){const o=node('option',select,p.name);o.value=p.id;}
          inviteForm.append(inviteSubmit);
        }
        const successors=members.filter(person=>person.id!==viewer);
        if(successors.length){
          const {f:transferForm,submit:transferSubmit}=form(root,'Transfer ownership',async()=>{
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
      button(root,'Refresh messages',async()=>{try{await refreshThread();}catch(e){if(!at.aborted)report(e);}},at);
      const leaveBox=node('details',root);node('summary',leaveBox,'Leave group');
      button(leaveBox,'Confirm leave group',async b=>{
        b.disabled=true;
        try{await api.leave(g.id,{signal:at});if(!at.aborted)await showList();}
        catch(e){if(!at.aborted)report(e);}finally{b.disabled=false;}
      },at);
    }catch(e){if(!at.aborted){messages.replaceChildren();report(e);}}
  }
  void showList();
  return {close,refresh:()=>selected?refreshThread():showList()};
}
