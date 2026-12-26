// Existing Deck Preferences UI, attached only to an explicitly verified
// account document. No guest storage, guessed defaults or provider identity.
import {validPreferences} from './preference-contract.mjs';
const same=(a,b)=>!!a&&!!b&&a.subject===b.subject&&a.generation===b.generation;
const equal=(a,b)=>!!a&&!!b&&a.target===b.target&&a.noInfinite===b.noInfinite&&a.budget===b.budget;
const description=p=>'Exclude infinite combos: '+(p.noInfinite?'Yes':'No')+' · Upgrade budget: '+(p.budget===null?'Any':'$'+p.budget)+' · Saved target: '+p.target;
export function mountAccountPreferences({window,currentScope,preferences,publish}){
  const doc=window.document;
  let closed=false,panel=null,sequence=0,lastReport=null;
  const scoped=s=>!closed&&same(s,currentScope());
  function active(p){return p===panel&&p.root.isConnected&&scoped(p.scope);}
  function clear(){
    ++sequence;
    if(!panel)return;
    const p=panel;panel=null;
    if(p.edit)preferences.cancel(p.edit.handle);
    if(p.review)preferences.cancel(p.review.handle);
    p.root.removeEventListener('change',p.change);
    p.root.removeEventListener('click',p.click);
    // When the document is retired, do not leave old values or a conflict
    // review in a still-connected element before the shell withdraws it.
    p.root.querySelector('[data-account-pref-fields]').hidden=true;
    p.root.querySelector('[data-account-pref-conflict]').hidden=true;
    for(const el of p.root.querySelectorAll('[data-account-pref]')){el.checked=false;el.disabled=true;}
    for(const el of p.root.querySelectorAll('[data-account-pref-detail]'))el.textContent='';
    p.status.textContent='';
  }
  function fields(p,values,enabled){
    const section=p.root.querySelector('[data-account-pref-fields]');
    section.hidden=!values;
    for(const input of section.querySelectorAll('[data-account-pref]')){
      input.disabled=!enabled;
      input.checked=!!values&&(input.dataset.accountPref==='noInfinite'?values.noInfinite:String(values.budget??'')===input.value);
    }
  }
  function statusFor(row){
    if(row.state==='conflict')return 'Settings changed on another device. Review both copies before choosing.';
    if(row.state==='queued')return 'Saved on this device; waiting to sync.';
    if(row.state==='synced-awaiting-read')return 'Saved; checking the cloud copy.';
    if(!row.preferences)return 'Account preferences are unavailable. Reconnect to check.';
    if(same(lastReport,row)&&lastReport.state==='checked'&&lastReport.revision===row.revision&&equal(lastReport.preferences,row.preferences))
      return 'Cloud preferences checked.';
    return lastReport?.state==='unavailable'?'Cloud check unavailable; showing saved account preferences.':'Showing saved account preferences.';
  }
  async function refresh(note){
    const s=currentScope(),ticket=++sequence;
    if(!s||closed){clear();return;}
    let row;
    try{row=await preferences.readCached();}catch{
      if(ticket===sequence&&panel&&active(panel)&&!panel.busy&&!panel.review){
        if(panel.edit)preferences.cancel(panel.edit.handle);panel.edit=null;
        fields(panel,null,false);panel.status.textContent='Account preferences are unavailable. Reconnect to check.';
      }
      return;
    }
    if(ticket!==sequence||!scoped(s)||!same(s,row))return;
    if(validPreferences(row.preferences))publish(row.preferences);
    const p=panel;if(!p||!active(p)||p.busy||p.review)return;
    if(p.edit){preferences.cancel(p.edit.handle);p.edit=null;}
    const conflict=p.root.querySelector('[data-account-pref-conflict]');
    const review=p.root.querySelector('[data-account-pref-action="review"]');
    const choices=p.root.querySelector('[data-account-pref-choices]');
    choices.hidden=true;review.hidden=false;
    conflict.hidden=row.state!=='conflict';
    fields(p,row.preferences,false);
    p.status.textContent=note||statusFor(row);
    if(!row.preferences||row.state==='conflict')return;
    let edit;
    try{edit=await preferences.beginEdit();}catch{if(ticket===sequence&&active(p))p.status.textContent='Settings changed. Reopen this screen or reconnect to check.';return;}
    if(ticket!==sequence||!active(p)||p.busy||p.review||!same(s,edit)){
      preferences.cancel(edit.handle);return;
    }
    if(!validPreferences(edit.preferences)){preferences.cancel(edit.handle);return;}
    p.edit=edit;fields(p,edit.preferences,true);
    publish(edit.preferences);
    p.status.textContent=note||statusFor(edit);
  }
  function onMount(){
    if(closed)return;
    const root=doc.querySelector('[data-account-preference-panel]'),s=currentScope();
    if(panel?.root===root&&same(panel.scope,s))return;
    if(panel)clear();
    if(!root||!s)return;
    const p={root,scope:{...s},status:root.querySelector('[data-account-pref-status]'),edit:null,review:null,busy:false};
    panel=p;
    fields(p,null,false);
    p.status.textContent='Checking account preferences…';
    p.change=async event=>{
      const control=event.target;
      if(!control.matches?.('[data-account-pref]')||!active(p)||p.busy||!p.edit)return;
      const edit=p.edit;
      const desired={...edit.preferences};
      if(control.dataset.accountPref==='noInfinite')desired.noInfinite=control.checked;
      else if(control.dataset.accountPref==='budget'&&control.checked)desired.budget=control.value===''?null:Number(control.value);
      else return;
      if(!validPreferences(desired)){fields(p,edit.preferences,true);return;}
      ++sequence;p.busy=true;p.edit=null;fields(p,desired,false);p.status.textContent='Saving to this device…';
      let note;
      try{const result=await preferences.save(edit.handle,desired);if(active(p)&&same(p.scope,result))publish(result.preferences);}
      catch{preferences.cancel(edit.handle);note='Couldn’t save this preference. Review the current settings and try again.';}
      finally{if(active(p)){p.busy=false;void refresh(note);}}
    };
    p.click=async event=>{
      const button=event.target.closest?.('[data-account-pref-action]');
      if(!button||!root.contains(button)||!active(p)||p.busy||button.disabled)return;
      const action=button.dataset.accountPrefAction;
      const reviewButton=root.querySelector('[data-account-pref-action="review"]');
      const choices=root.querySelector('[data-account-pref-choices]');
      if(action==='cancel'){
        if(p.review)preferences.cancel(p.review.handle);
        p.review=null;void refresh();return;
      }
      if(action==='review'&&!p.review){
        ++sequence;p.busy=true;button.disabled=true;p.status.textContent='Checking both preference copies…';
        let result;
        try{
          result=await preferences.prepareConflict();
          if(!active(p)||!same(p.scope,result)){preferences.cancel(result.handle);return;}
          if(!validPreferences(result.local)||!validPreferences(result.cloud)){preferences.cancel(result.handle);throw Error('Invalid settings');}
          p.review=result;
          root.querySelector('[data-account-pref-detail="local"]').textContent=description(result.local);
          root.querySelector('[data-account-pref-detail="cloud"]').textContent=description(result.cloud);
          choices.hidden=false;reviewButton.hidden=true;
          p.status.textContent='Choose which recommendation settings to keep.';
        }catch{if(active(p))p.status.textContent='Couldn’t verify both copies. Reconnect and try again.';}
        finally{if(active(p)){p.busy=false;button.disabled=false;}}
        return;
      }
      if(!p.review||!['keep-local','keep-cloud'].includes(action))return;
      ++sequence;p.busy=true;
      const reviewed=p.review;
      for(const el of choices.querySelectorAll('button'))el.disabled=true;
      p.status.textContent='Checking your selected copy…';
      let note;
      try{const result=await preferences.confirmConflict(reviewed.handle,action);if(active(p)&&same(p.scope,result))publish(result.preferences);}
      catch{preferences.cancel(reviewed.handle);note='Couldn’t confirm the selected copy. Review both copies again.';}
      finally{if(active(p)){
        p.review=null;p.busy=false;for(const el of choices.querySelectorAll('button'))el.disabled=false;
        void refresh(note);
      }}
    };
    root.addEventListener('change',p.change);root.addEventListener('click',p.click);
    void refresh();
  }
  const observer=new window.MutationObserver(onMount);
  observer.observe(doc.body,{childList:true,subtree:true});
  const identity=()=>{
    if(panel&&!scoped(panel.scope))clear();
    onMount();void refresh();
  };
  for(const event of ['evercraft:account-changed','evercraft:account-session-cleared','storage','pageshow'])window.addEventListener(event,identity);
  onMount();void refresh();
  return {
    notify(report){if(scoped(report)){lastReport=report;void refresh();}},
    close(){closed=true;observer.disconnect();for(const event of ['evercraft:account-changed','evercraft:account-session-cleared','storage','pageshow'])window.removeEventListener(event,identity);clear();}
  };
}
