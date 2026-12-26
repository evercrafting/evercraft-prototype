// Sealed account-settings profile editor; never invoke guest profile save or
// legacy Social writer. The existing account lifecycle owns durable intent.
import {validProfile} from './profile-contract.mjs';
import {createVerifiedProfileReader} from './profile-sync.mjs';
export {createVerifiedProfileReader};
const same=(a,b)=>!!a&&!!b&&a.subject===b.subject&&a.generation===b.generation;
const equal=(a,b)=>!!a&&!!b&&['name','handle','bio','theme','discoverable','acceptsRequests'].every(key=>a[key]===b[key]);
const describe=v=>[
  ['Display name',v.name],['Username',v.handle?'@'+v.handle:'Not set'],['Biography',v.bio||'Not set'],
  ['Profile accent',v.theme],['Profile visibility',v.discoverable?'Discoverable':'Private'],['Friend requests',v.acceptsRequests?'Allowed':'Off']
];
export function mountAccountProfile({window,currentScope,client,profile}){
  const doc=window.document,read=createVerifiedProfileReader({enabled:true,client,currentScope});
  let closed=false,panel=null,ticket=0,lastReport=null;
  const create=(tag,cls,value)=>{const el=doc.createElement(tag);if(cls)el.className=cls;if(value)el.textContent=value;return el;};
  const button=(action,text,primary=false)=>{
    const el=create('button','btn ec-action '+(primary?'ec-action--primary':'ec-action--secondary'),text);
    el.type='button';el.dataset.accountProfileAction=action;return el;
  };
  function clearValues(p){p.fields.replaceChildren();p.fields.hidden=true;}
  function clear(){
    ++ticket;
    if(!panel)return;
    const p=panel;panel=null;
    if(p.edit)profile?.cancel(p.edit.handle);
    if(p.review)profile?.cancel(p.review.handle);
    p.root.removeEventListener('click',p.click);
    clearValues(p);p.status.textContent='';p.root.remove();
  }
  function current(p){return !closed&&p===panel&&p.root.isConnected&&same(p.scope,currentScope());}
  function values(parent,v){
    for(const [label,detail] of describe(v)){
      const row=create('div','settings-account-value');
      row.append(create('b','',label),create('small','',detail));parent.append(row);
    }
  }
  function status(row){
    if(row.state==='rejected')return 'That username is taken. Correct it to sync your saved edits. Account privacy changes are not confirmed yet.';
    if(row.state==='conflict')return 'Profile changed on another device. Review both copies before choosing.';
    if(row.state==='queued')return 'Saved on this device; waiting to sync. Account privacy changes are not confirmed yet.';
    if(row.state==='synced-awaiting-read')return 'Saved; checking the cloud copy.';
    if(!row.profile)return 'Account profile unavailable. Reconnect to check.';
    if(same(lastReport,row)&&lastReport.state==='checked'&&lastReport.revision===row.revision&&equal(lastReport.profile,row.profile))
      return 'Account profile checked.';
    return 'Showing saved account profile. Reconnect to check for changes.';
  }
  function summary(p,row){
    clearValues(p);
    if(!validProfile(row.profile)){p.status.textContent=status(row);return;}
    values(p.fields,row.profile);p.fields.hidden=false;
    if(profile){
      p.fields.append(button(row.state==='conflict'?'review':'edit',row.state==='conflict'?'Review profile changes':row.state==='rejected'?'Correct username':'Edit profile',true));
    }
    p.status.textContent=profile?status(row):'Profile verified. Editing is unavailable on this device.';
  }
  async function refresh(){
    const p=panel;
    if(!p||!current(p)){clear();return;}
    // Never replace an open draft or a deliberate conflict review on a
    // reconnect, foreground event, or another tab's acknowledgement.
    if(p.busy||p.edit||p.review)return;
    const seq=++ticket;
    try{
      let row;
      if(profile)row=await profile.readCached();
      else{
        const checked=await read();
        if(!checked.isCurrent())return;
        row={...checked,state:'checked'};
      }
      if(seq!==ticket||!current(p)||!same(p.scope,row)||p.edit||p.review||p.busy)return;
      summary(p,row);
    }catch{
      if(seq===ticket&&current(p)){clearValues(p);p.status.textContent='Account profile unavailable. Reconnect to check.';}
    }
  }
  function editor(p,edit){
    clearValues(p);p.fields.hidden=false;
    const group=create('div','profile-edit-group');p.inputs={};
    function field(key,label,type,max){
      const wrap=create('label','fld');wrap.append(create('span','',label));
      const el=create(type==='textarea'?'textarea':type==='select'?'select':'input','');
      if(type==='textarea'){el.rows=3;el.className='ptext';}
      else if(type==='select'){
        for(const theme of ['violet','ember','teal']){const option=create('option','',theme[0].toUpperCase()+theme.slice(1));option.value=theme;el.append(option);}
      }else el.type=type;
      if(max)el.maxLength=max;
      el.dataset.accountProfileInput=key;el.value=edit.profile[key]??'';
      if(key==='handle'){el.autocapitalize='none';el.autocomplete='off';}
      if(key==='name')el.required=true;
      p.inputs[key]=el;wrap.append(el);group.append(wrap);
    }
    field('name','Display name','text',80);field('handle','Username','text',24);field('bio','Biography','textarea',280);field('theme','Profile accent','select');
    for(const [key,label,detail] of [['discoverable','Discoverable profile','Let signed-in players find my username and see my biography.'],['acceptsRequests','Allow friend requests','Accept new friend requests.']]){
      const wrap=create('label','ec-switch-row'),copy=create('span',''),el=create('input','');
      copy.append(create('b','',label),create('small','',detail));el.type='checkbox';el.setAttribute('role','switch');el.setAttribute('aria-label',label);
      el.dataset.accountProfileInput=key;el.checked=edit.profile[key];p.inputs[key]=el;wrap.append(copy,el);group.append(wrap);
    }
    const actions=create('div','acts');actions.append(button('cancel','Cancel'),button('save','Save profile',true));
    p.fields.append(group,actions);p.status.textContent=edit.state==='rejected'?'That username is taken. Choose a different username. Your other edits are retained.':'Changes save on this device first and sync when connected.';
  }
  function reviewPanel(p,review){
    clearValues(p);p.fields.hidden=false;
    p.fields.append(create('b','','Saved on this device'));values(p.fields,review.local);
    p.fields.append(create('b','','Current account profile'));values(p.fields,review.cloud);
    const actions=create('div','acts');actions.append(button('cancel','Cancel'),button('keep-cloud','Use account profile'),button('keep-local','Keep my changed fields',true));
    p.fields.append(actions);p.status.textContent='Choose which changes to keep. Unedited fields keep their current account values.';
  }
  async function onClick(p,event){
    const target=event.target.closest?.('[data-account-profile-action]');
    if(!target||!p.root.contains(target)||target.disabled||!current(p)||p.busy||!profile)return;
    event.preventDefault();event.stopPropagation();
    const action=target.dataset.accountProfileAction;
    if(action==='cancel'){
      if(p.edit)profile.cancel(p.edit.handle);
      if(p.review)profile.cancel(p.review.handle);
      p.edit=null;p.review=null;p.inputs=null;void refresh();return;
    }
    ++ticket;p.busy=true;
    const locked=[...p.fields.querySelectorAll('input,textarea,select,button')].filter(el=>!el.disabled);
    for(const el of locked)el.disabled=true;
    let message='';
    try{
      if(action==='edit'&&!p.edit&&!p.review){
        const edit=await profile.beginEdit();
        if(!current(p)||!same(p.scope,edit)){profile.cancel(edit.handle);return;}
        p.edit=edit;editor(p,edit);return;
      }
      if(action==='review'&&!p.edit&&!p.review){
        p.status.textContent='Checking both profile copies…';
        const review=await profile.prepareConflict();
        if(!current(p)||!same(p.scope,review)){profile.cancel(review.handle);return;}
        p.review=review;reviewPanel(p,review);return;
      }
      if(action==='save'&&p.edit){
        const input=p.inputs;
        const desired={name:input.name.value.trim(),handle:input.handle.value.trim().toLowerCase()||null,bio:input.bio.value.trim(),
          theme:input.theme.value,discoverable:input.discoverable.checked,acceptsRequests:input.acceptsRequests.checked};
        if(p.edit.state==='rejected'&&desired.handle===p.edit.rejectedValue){p.status.textContent='Choose a different username. Your other edits are retained.';return;}
        if(!validProfile(desired,true)){p.status.textContent='Check your name, username and biography.';return;}
        p.status.textContent='Saving to this device…';
        const result=await profile.save(p.edit.handle,desired);
        if(!current(p)||!same(p.scope,result))return;
        p.edit=null;p.inputs=null;summary(p,result);
      }else if(p.review&&['keep-cloud','keep-local'].includes(action)){
        p.status.textContent='Checking your selected copy…';
        const result=await profile.confirmConflict(p.review.handle,action);
        if(!current(p)||!same(p.scope,result))return;
        p.review=null;summary(p,result);
      }
    }catch{
      if(current(p))message=p.edit?'Couldn’t save. Your draft is still here. If the profile changed elsewhere, cancel and review the latest copy.':
        'Couldn’t check the current profile. Reconnect and try again.';
    }finally{
      if(current(p)){
        for(const el of locked)if(el.isConnected)el.disabled=false;
        p.busy=false;if(message)p.status.textContent=message;
        else if(!p.edit&&!p.review)void refresh();
      }
    }
  }
  function onMount(){
    if(closed)return;
    if(panel&&current(panel))return;
    if(panel)clear();
    const scope=currentScope();
    if(!scope||window.location.hash!=='#/settings/account')return;
    const link=doc.querySelector('a[href="#/profile/edit?from=settings-account"]');
    if(!link)return;
    const root=create('div','');root.dataset.accountProfileSummary='';
    const fields=create('div','');fields.hidden=true;
    const status=create('p','settings-account-status','Checking account profile…');status.setAttribute('role','status');
    root.append(fields,status);link.replaceWith(root);
    const p={root,fields,status,scope:{...scope},busy:false,edit:null,review:null};
    panel=p;p.click=event=>void onClick(p,event);root.addEventListener('click',p.click);void refresh();
  }
  const observer=new window.MutationObserver(onMount);
  observer.observe(doc.body,{childList:true,subtree:true});
  const identity=()=>{if(panel&&!current(panel))clear();const prior=panel;onMount();if(prior&&prior===panel)void refresh();};
  const visible=()=>{if(!doc.hidden)identity();};
  const events=['evercraft:account-changed','evercraft:account-session-cleared','storage','pageshow','online'];
  for(const event of events)window.addEventListener(event,identity);
  doc.addEventListener('visibilitychange',visible);
  onMount();
  return {notify(report){if(same(report,currentScope())){lastReport=report;void refresh();}},close(){
    closed=true;observer.disconnect();for(const event of events)window.removeEventListener(event,identity);
    doc.removeEventListener('visibilitychange',visible);clear();
  }};
}
