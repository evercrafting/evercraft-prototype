// Reuse the authenticated self-profile endpoint, not the guest profile or
// Social's legacy write path. The document is already sealed by shell-mount.
const same=(a,b)=>!!a&&!!b&&a.subject===b.subject&&a.generation===b.generation;
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(x);
const unavailable=()=>Error('Verified account profile unavailable');

export function createVerifiedProfileReader({enabled=false,client,currentScope}){
  return async function read(){
    const s=currentScope();
    if(enabled!==true||!uuid(s?.subject)||!Number.isSafeInteger(s.generation)||s.generation<0||
       typeof client?.verifiedProfile!=='function')throw unavailable();
    const scope={subject:s.subject,generation:s.generation};
    const checked=await client.verifiedProfile();
    if(!same(scope,currentScope())||typeof checked?.isCurrent!=='function'||!checked.isCurrent()||
       !Array.isArray(checked.data))throw unavailable();
    const rows=checked.data.filter(row=>row?.relationship==='self');
    const row=rows[0];
    if(rows.length!==1||typeof row.id!=='string'||row.id.toLowerCase()!==scope.subject||
       typeof row.display_name!=='string'||!row.display_name.trim()||row.display_name.length>80||row.display_name.includes('@')||
       !(row.handle===null||row.handle===''||typeof row.handle==='string'&&/^[a-z0-9_]{3,24}$/.test(row.handle))||
       !(row.bio===null||typeof row.bio==='string'&&row.bio.length<=280)||
       typeof row.discoverable!=='boolean'||typeof row.accepts_requests!=='boolean')throw unavailable();
    const profile={name:row.display_name,handle:row.handle||null,bio:row.bio||'',
      discoverable:row.discoverable,acceptsRequests:row.accepts_requests};
    if(!same(scope,currentScope())||!checked.isCurrent())throw unavailable();
    // Return only profile fields; never expose email, provider metadata, row
    // identifiers, keys or tokens. The proof is opaque and checked on paint.
    return {...scope,profile,isCurrent:()=>same(scope,currentScope())&&checked.isCurrent()};
  };
}

export function mountAccountProfile({window,currentScope,client}){
  const doc=window.document;
  const read=createVerifiedProfileReader({enabled:true,client,currentScope});
  let closed=false,panel=null,ticket=0;
  const create=(tag,cls,value)=>{const el=doc.createElement(tag);if(cls)el.className=cls;if(value)el.textContent=value;return el;};
  function clearValues(p){p.fields.replaceChildren();p.fields.hidden=true;}
  function clear(){
    ++ticket;
    if(!panel)return;
    const p=panel;panel=null;
    clearValues(p);p.status.textContent='';p.root.remove();
  }
  function current(p){return !closed&&p===panel&&p.root.isConnected&&same(p.scope,currentScope());}
  async function refresh(){
    const p=panel;
    if(!p||!current(p)){clear();return;}
    const seq=++ticket;
    clearValues(p);
    p.status.textContent='Checking account profile…';
    try{
      const result=await read();
      if(seq!==ticket||!current(p)||!same(p.scope,result)||!result.isCurrent())return;
      const v=result.profile;
      const value=(label,detail)=>{
        const row=create('div','settings-account-value');
        row.append(create('b','',label),create('small','',detail));return row;
      };
      // DOM text nodes only: user-written bio/name cannot execute markup.
      p.fields.replaceChildren(value('Display name',v.name),value('Username',v.handle?'@'+v.handle:'Not set'),
        value('Biography',v.bio||'Not set'),value('Profile visibility',v.discoverable?'Discoverable':'Private'),
        value('Friend requests',v.acceptsRequests?'Allowed':'Off'));
      if(!result.isCurrent()||!current(p)){clear();return;}
      p.fields.hidden=false;
      p.status.textContent='Profile verified. Editing is not available in this account library yet.';
    }catch{
      if(seq===ticket&&current(p))p.status.textContent='Account profile unavailable. Reconnect to check.';
    }
  }
  function onMount(){
    if(closed)return;
    if(panel&&current(panel))return;
    if(panel)clear();
    const s=currentScope();
    if(!s||window.location.hash!=='#/settings/account')return;
    const link=doc.querySelector('a[href="#/profile/edit?from=settings-account"]');
    if(!link)return;
    // Replace only the sealed account route's unsupported guest edit link.
    const root=create('div','');root.dataset.accountProfileSummary='';
    const fields=create('div','');fields.hidden=true;
    const status=create('p','settings-account-status','Checking account profile…');status.setAttribute('role','status');
    root.append(fields,status);link.replaceWith(root);
    panel={root,fields,status,scope:{...s}};void refresh();
  }
  const observer=new window.MutationObserver(onMount);
  observer.observe(doc.body,{childList:true,subtree:true});
  const identity=()=>{
    if(panel&&!current(panel))clear();
    const prior=panel;onMount();if(prior&&prior===panel)void refresh();
  };
  const visible=()=>{if(!doc.hidden)identity();};
  const events=['evercraft:account-changed','evercraft:account-session-cleared','storage','pageshow','online'];
  for(const event of events)window.addEventListener(event,identity);
  doc.addEventListener('visibilitychange',visible);
  onMount();
  return {close(){closed=true;observer.disconnect();for(const event of events)window.removeEventListener(event,identity);
    doc.removeEventListener('visibilitychange',visible);clear();}};
}
