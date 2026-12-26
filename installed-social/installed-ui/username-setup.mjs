export function lowercaseUsernameInput(input) {
  const normalize = event => {
    if (event.isComposing) return;
    const {value,selectionStart,selectionEnd,selectionDirection}=input;
    const lowercase=value.toLowerCase();
    if (value === lowercase) return;
    input.value=lowercase;
    if (selectionStart != null && selectionEnd != null)
      input.setSelectionRange(value.slice(0,selectionStart).toLowerCase().length,
        value.slice(0,selectionEnd).toLowerCase().length,selectionDirection);
  };
  input.addEventListener('input',normalize);
  input.addEventListener('compositionend',normalize);
}

export function usernameHandle(value){
  const handle=value.trim().replace(/^@/,'').replace(/\s+/g,'_').toLowerCase();
  return /^[a-z0-9_]{3,24}$/.test(handle)?handle:null;
}

export function installUsernameSetup({api,snapshot,refresh,accountWriter=()=>window.EvercraftAccountSyncProfileWrite}){
  const dialog=document.createElement('dialog');
  dialog.className='username-setup';
  dialog.setAttribute('aria-labelledby','username-title');
  dialog.innerHTML=`<form>
    <header><span class="username-brand">EverCraft</span><h1 id="username-title">Choose your username</h1>
    <p>Use one name to introduce yourself and help friends find you.</p></header>
    <label class="fld"><span>Username</span><input name="username" required maxlength="40" autocomplete="off" autocapitalize="none" spellcheck="false" aria-describedby="username-preview"></label>
    <p id="username-preview" class="username-preview"></p>
    <label class="username-private"><span><strong>Private profile</strong><small>Only friends can view your profile. You’ll stay out of search.</small></span><input type="checkbox" name="private"></label>
    <p class="username-error" role="status"></p>
    <button class="btn pri" type="submit">Create profile</button>
    <button class="btn" type="button" data-a="signout">Sign out</button>
  </form>`;
  document.body.append(dialog);
  const form=dialog.querySelector('form');
  const username=form.elements.username, privateProfile=form.elements.private;
  const preview=dialog.querySelector('.username-preview'), status=dialog.querySelector('.username-error');
  const submit=form.querySelector('[type=submit]');
  let generation, active;
  // Never let a private shell redraw delete the verified username setup
  // dialog, nor admit forged matching markup into its input event fence.
  Object.defineProperty(window,'EvercraftInstalledUsernameSurface',{value:Object.freeze({root:dialog,
    isCurrent:()=>dialog.open&&snapshot()?.state==='signed-in'&&snapshot()?.needsUsername===true&&snapshot()?.generation===generation,
    withdraw(){active?.abort();if(dialog.open)dialog.close();generation=undefined;form.reset();status.textContent='';}
  }),writable:false,configurable:false});
  const showPreview=()=>{
    const handle=usernameHandle(username.value);
    preview.textContent=handle?'Your handle is @'+handle:'Use 3–24 letters, numbers, or underscores. Spaces become underscores.';
  };
  function update(){
    const account=snapshot();
    if(account?.state!=='signed-in'||!account.needsUsername){
      active?.abort();
      if(dialog.open)dialog.close();
      generation=undefined;
      return;
    }
    if(generation!==account.generation){
      active?.abort();
      generation=account.generation;
      form.reset();
      status.textContent='';
      submit.disabled=false;
      const suggested=account.name!=='Player'&&usernameHandle(account.name);
      if(suggested)username.value=account.name.toLowerCase();
      showPreview();
    }
    if(!dialog.open)dialog.showModal();
  }
  lowercaseUsernameInput(username);
  for (const event of ['input','compositionend']) username.addEventListener(event,()=>{status.textContent='';showPreview();});
  dialog.addEventListener('cancel',event=>event.preventDefault());
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(submit.disabled||!dialog.open)return;
    const handle=usernameHandle(username.value);
    if(!handle){status.textContent='Enter a username with 3–24 letters, numbers, or underscores.';username.focus();return;}
    const isPublic=!privateProfile.checked;
    const request=active=new AbortController(), started=generation;
    const current=()=>!request.signal.aborted&&snapshot()?.generation===started&&snapshot()?.state==='signed-in';
    submit.disabled=true;
    status.textContent='Creating your profile…';
    try{
      const {data}=await api('/api/home-screen/social?view=profile',null,request.signal);
      if(!current())return;
      if(data?.relationship!=='self')throw Error('Profile unavailable');
      if(!data.handle){
        const writer=accountWriter();
        if(writer!==undefined){
          const previous={name:(data.display_name||'Player').trim(),handle:null,bio:(data.bio||'').trim(),theme:data.theme||'violet',
            discoverable:Boolean(data.discoverable),acceptsRequests:Boolean(data.accepts_requests)};
          if(typeof writer!=='function'||await writer({subject:data.id,previous,desired:{...previous,handle,discoverable:isPublic},live:current,onboarding:true})!==true)throw Error('Profile unavailable');
        }else await api('/api/home-screen/social',{operation:'profile',name:data.display_name||'Player',handle,bio:data.bio||'',theme:data.theme||'violet',
          discoverable:isPublic,requests:Boolean(data.accepts_requests)},request.signal);
        if(!current())return;
      }
      const verified=await refresh();
      if(verified?.state==='signed-in'&&verified.generation===started&&verified.handle){
        window.dispatchEvent(new CustomEvent('evercraft:username-created'));
        update();
      }else if(current())status.textContent='Couldn’t confirm your profile. Try again.';
    }catch(error){
      if(current())status.textContent=error?.status===409?'That username is taken. Try another one.':'Couldn’t create your profile. Try again.';
    }finally{
      if(current())submit.disabled=false;
    }
  });
  window.addEventListener('evercraft:account-changed',update);
  update();
  return {show:update,required:()=>Boolean(snapshot()?.needsUsername)};
}
