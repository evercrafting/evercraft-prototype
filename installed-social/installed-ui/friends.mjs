import { friendInviteLink, formatFriendCode, parseFriendInvite, scanFriendCamera } from './friend-invite.mjs';
import { conversationPreview, privateThreadMemory, timeLabel } from './message-interaction.mjs';
import { pagesClient } from '../pages-client.mjs';
import { installedSocialTransport, targetCoverage } from './installed-transport.mjs';
(() => {
  const appURL = 'https://evercrafting.github.io/evercraft-prototype/';
  if (location.origin !== 'https://evercrafting.github.io' || location.pathname !== '/evercraft-prototype/') return;
  const broker = pagesClient({browser:window,appURL,brokerURL:'https://evercraft-owner-social.evercraft-app.workers.dev',authorizationURL:'https://evercraft-owner-social.evercraft-app.workers.dev',authorizationPath:'/auth/pages-social'});
  const {api, coverage} = installedSocialTransport({client:broker,coverage:targetCoverage});
  const views = new Map([['profile', 'Profile'], ['friends', 'Friends'], ['messages', 'Messages'], ['inbox', 'Inbox']]);
  const presentation = {
    profile: { art: '♙', eyebrow: 'Your identity', heading: 'Make it yours', copy: 'Set your display name, bio, and accent. Your decks stay on this device.', empty: 'This profile isn’t available.' },
    friends: { art: '◇', eyebrow: 'Your circle', heading: 'Find your people', copy: 'Add someone by friend code or username and manage incoming and sent requests.', empty: 'No friends yet.' },
    messages: { art: '▱', eyebrow: 'Conversations', heading: 'Keep the conversation going', copy: 'Read and send private messages with people you’ve added as friends.', empty: 'No conversations yet.' },
    inbox: { art: '◈', eyebrow: 'Activity', heading: 'Catch up in one place', copy: 'Find friend requests, messages, and other alerts without leaving Evercraft.', empty: 'You’re all caught up.' },
  };
  const resumeKey = 'evercraft:installed-pilot:v1:resume';
  const inviteKey = 'evercraft:installed-pilot:v1:pending-friend';
  function rememberInvite(code) {
    try { sessionStorage.setItem(inviteKey, JSON.stringify({ code, expires: Date.now() + 600000 })); } catch {}
  }
  function pendingInvite() {
    try {
      const pending = JSON.parse(sessionStorage.getItem(inviteKey) || 'null');
      return pending?.expires > Date.now() ? formatFriendCode(pending.code) : null;
    } catch { return null; }
  }
  function forgetInvite() { try { sessionStorage.removeItem(inviteKey); } catch {} }
  const dialog = document.createElement('dialog');
  dialog.id = 'staging-friends';
  dialog.setAttribute('aria-labelledby', 'staging-friends-title');
  dialog.innerHTML = '<header class="social-header"><div><p class="social-kicker">Evercraft Social</p><h2 id="staging-friends-title" tabindex="-1">Friends</h2></div><form method="dialog"><button type="submit" class="btn social-close" aria-label="Close Social">×</button></form></header><nav aria-label="Social sections"></nav><p role="status" class="social-status"></p><div class="account-body"></div>';
  document.body.append(dialog);
  const title = dialog.querySelector('h2');
  const nav = dialog.querySelector('nav');
  const status = dialog.querySelector('[role=status]');
  const content = dialog.querySelector('.account-body');
  let request, currentView, currentDetail, priorHash, writeBusy = false;
  let conversationScroll = 0;
  const messageMemory = privateThreadMemory();
  const accountSnapshot = () => window.EvercraftAccount?.snapshot?.();
  let lastAccount = accountSnapshot();
  const syncViewport = () => {
    if (dialog.open && window.visualViewport?.height) dialog.style.setProperty('--social-safe-height', Math.floor(window.visualViewport.height)+'px');
  };
  window.visualViewport?.addEventListener('resize',syncViewport);
  window.addEventListener('evercraft:account-changed', () => {
    const next = accountSnapshot();
    const changed = lastAccount?.state !== next?.state || lastAccount?.generation !== next?.generation;
    lastAccount = next;
    messageMemory.check(next);
    if (changed) {
      conversationScroll = 0;
      if (dialog.open && currentView === 'messages') {
        request?.abort();
        void open('messages', currentDetail);
      }
    }
  });

  function node(tag, text, parent, attributes = {}) {
    const item = document.createElement(tag);
    if (text != null) item.textContent = text;
    for (const [key, value] of Object.entries(attributes)) item.setAttribute(key, value);
    parent.append(item);
    return item;
  }
  function button(text, parent, click) {
    const item = node('button', text, parent, { type: 'button', class: 'btn' });
    item.addEventListener('click', click);
    return item;
  }
  function field(parent, label, attrs, initial, tag = 'input') {
    const row = node('label', label, parent);
    const input = node(tag, null, row, attrs);
    if (initial != null) input.value = initial;
    return input;
  }
  function list(rows, parent, render, empty) {
    if (!rows?.length) { node('p', empty, parent); return; }
    const ul = node('ul', null, parent);
    for (const row of rows) render(row, node('li', null, ul));
  }
  function intro(view, state, message) {
    const info = presentation[view];
    const panel = node('section', null, content, { class: 'social-intro', 'data-state': state });
    const stamp = node('span', info.art, panel, { class: 'social-stamp', 'aria-hidden': 'true' });
    stamp.dataset.view = view;
    node('p', info.eyebrow, panel, { class: 'social-kicker' });
    node('h3', state === 'signed-out' ? info.heading : state === 'restricted' ? 'Not available to this account' : state === 'error' ? 'This view couldn’t load' : info.empty, panel);
    node('p', message || info.copy, panel, { class: 'social-copy' });
    return panel;
  }
  function initials(value) {
    return String(value || '').trim().split(/\s+/).slice(0, 2).map(part => Array.from(part)[0] || '').join('').toUpperCase() || '◇';
  }
  function hash(view) { return '#/account-' + view; }
  async function query(view, params = {}) {
    const signal = request?.signal;
    if (accountSnapshot()?.state === 'signed-out') throw Object.assign(Error('Sign in to Evercraft'), {status:401});
    const value = await api('/api/home-screen/social?' + new URLSearchParams({ view, ...params }), null, signal);
    signal?.throwIfAborted();
    return value.data;
  }
  async function write(payload, then, path = '/api/home-screen/social') {
    if (writeBusy) return;
    writeBusy = true;
    const started = request;
    status.textContent = 'Saving…';
    try {
      await api(path, payload, started?.signal);
      if (request !== started || started?.signal.aborted) return;
      status.textContent = 'Saved.';
      await then?.();
    } catch (error) {
      if (request !== started || started?.signal.aborted) return;
      status.textContent = error.status === 409 ? 'That value is already in use.' : error.status === 401 ? 'Your session expired. Reopen this screen to sign in.' : 'Couldn’t save. Please try again.';
    } finally { writeBusy = false; }
  }
  function renderActions(person, parent, options = {}) {
    const ops = { none: ['send'], incoming: ['accept', 'decline'], outgoing: ['cancel'], friend: ['remove'] }[person.relationship] || [];
    const labels = { send: 'Send request', accept: 'Accept', decline: 'Decline', cancel: 'Cancel request', remove: 'Remove friend' };
    if (person.relationship === 'friend') button('Message', parent, () => void open('messages', person.id));
    for (const action of ops) {
      if (action === 'remove' && !options.allowRemove) continue;
      const progress = node('span', '', parent, { class:'social-action-state', role:'status' });
      const control = button(labels[action], parent, async () => {
        if (writeBusy || control.disabled) return;
        if (action === 'remove' && !window.confirm('Remove this friend?')) return;
        const started = request;
        writeBusy = true;
        control.disabled = true;
        control.setAttribute('aria-busy','true');
        control.textContent = action==='send' ? 'Sending…' : 'Working…';
        progress.textContent = '';
        function confirmed(label,message) {
          control.textContent = label;
          progress.textContent = message;
          control.removeAttribute('aria-busy');
        }
        try {
          await api('/api/home-screen/social',{operation:'friend',action,peer:person.id,code:options.code},started?.signal);
          if (request!==started||started?.signal.aborted) return;
          if(action==='send') {
            confirmed('Pending','Friend request sent.');
            return;
          }
          confirmed({accept:'Accepted',decline:'Declined',cancel:'Canceled',remove:'Removed'}[action]||'Saved','Friend list updated.');
          await open(currentView);
        } catch (error) {
          if (request!==started||started?.signal.aborted) return;
          // A response can be lost after the server creates the request. Verify
          // the existing peer status before exposing Retry.
          if (action==='send'&&error.status!==401&&error.status!==403) {
            try {
              const verified = (await query('friends')).find(item=>item.id===person.id);
              if(request!==started||started?.signal.aborted)return;
              if(verified?.relationship==='outgoing'){confirmed('Pending','Friend request is pending.');return;}
              if(verified?.relationship==='friend'){confirmed('Friends','You’re already friends.');return;}
              if(verified?.relationship==='incoming'){confirmed('Review requests','This person has sent you a request.');return;}
            } catch { if (request!==started||started?.signal.aborted) return; }
          }
          control.textContent = labels[action];
          control.removeAttribute('aria-busy');
          control.disabled = false;
          progress.textContent = error.status===401 ? 'Sign back in to resume.'
            : error.status===403 ? 'This action isn’t available for this account.'
            : 'Couldn’t confirm this change. Try again.';
        } finally { writeBusy=false; }
      });
    }
  }
  async function showProfile(peer) {
    const profile = peer && !coverage.peerProfile
      ? ((await query('friends')).find(person => person.id === peer) || null)
      : await query('profile', peer ? { peer } : {});
    if (!profile) { intro('profile', 'empty', 'No profile details are available here.'); return; }
    const card = node('section', null, content, { class: 'social-card social-profile' });
    node('span', initials(profile.display_name), card, { class: 'social-avatar', 'aria-hidden': 'true' });
    const identity = node('div', null, card, { class: 'social-identity' });
    node('p', profile.relationship === 'self' ? 'Your Social profile' : 'Social profile', identity, { class: 'social-kicker' });
    node('h3', profile.display_name, identity);
    if (profile.handle) node('p', '@' + profile.handle, identity, { class: 'social-copy' });
    if (profile.bio) node('p', profile.bio, card, { class: 'social-bio' });
    if (profile.relationship !== 'self') { renderActions(profile, card, { allowRemove: true }); return; }
    const details = node('details', null, card);
    node('summary', 'Edit profile', details);
    const form = node('form', null, details);
    const name = field(form, 'Display name', { maxlength: 80, required: '' }, profile.display_name);
    const handle = field(form, 'Username', { maxlength: 24, pattern: '[A-Za-z0-9_]{3,24}', autocapitalize: 'none' }, profile.handle || '');
    const bio = field(form, 'Bio', { maxlength: 280, rows: 3 }, profile.bio, 'textarea');
    const theme = field(form, 'Accent', {}, null, 'select');
    for (const option of ['violet', 'ember', 'teal']) node('option', option, theme, { value: option });
    theme.value = profile.theme;
    const discoverable = field(form, 'Discoverable by username', { type: 'checkbox' }); discoverable.checked = !!profile.discoverable; discoverable.disabled = true;
    const accept = field(form, 'Accept new friend requests', { type: 'checkbox' }); accept.checked = !!profile.accepts_requests;
    node('button', 'Save profile', form, { type: 'submit', class: 'btn pri' });
    form.addEventListener('submit', event => {
      event.preventDefault();
      void write({ operation: 'profile', name: name.value, handle: handle.value, bio: bio.value, theme: theme.value, discoverable: discoverable.checked, requests: accept.checked }, () => open('profile'));
    });
  }
  async function showFriends(invite) {
    const viewing = request;
    const [people, code] = await Promise.all([query('friends'), coverage.friendCode ? query('own-code') : null]);
    viewing.signal.throwIfAborted();
    const socialInvite = formatFriendCode(invite) || pendingInvite();
    const ownerCode = formatFriendCode(code);
    const add = node('details', null, content, { class: 'social-card social-add' });
    node('summary', 'Add a friend', add);
    const friendState = node('p', '', add, { class: 'social-copy', role: 'status' });
    const link = ownerCode ? friendInviteLink(ownerCode) : null;
    if (link) {
      const own = node('p', 'Your friend code ', add, { class: 'social-copy' });
      node('code', ownerCode.match(/.{4}/g).join('-'), own);
      const tools = node('div', null, add, { class: 'social-friend-tools' });
      const qr = node('section', null, add, { class: 'social-qr', hidden: '' });
      const qrToggle = button('Show my QR', tools, async () => {
        if (!qr.hidden) { qr.hidden = true; qrToggle.setAttribute('aria-expanded', 'false'); return; }
        qr.hidden = false;
        qrToggle.setAttribute('aria-expanded', 'true');
        if (qr.firstElementChild) return;
        try {
          const { default: createQr } = await import('../vendor/qrcode.mjs');
          if (viewing.signal.aborted) return;
          const image = createQr(0, 'M');
          image.addData(link);
          image.make();
          node('img', null, qr, { src: image.createDataURL(5, 20), width: '200', height: '200', alt: 'Your Evercraft friend invite QR code' });
        } catch {
          qr.hidden = true;
          qrToggle.setAttribute('aria-expanded', 'false');
          friendState.textContent = 'QR unavailable. Share the code or link instead.';
        }
      });
      qrToggle.setAttribute('aria-expanded', 'false');
      const share = node('input', null, add, { readonly: '', hidden: '', 'aria-label': 'Your friend invite link' });
      share.value = link;
      share.addEventListener('focus', () => share.select());
      function revealLink() { share.hidden = false; share.focus(); share.select(); }
      button('Copy link', tools, async () => {
        try { await navigator.clipboard.writeText(link); friendState.textContent = 'Friend invite link copied.'; }
        catch { revealLink(); friendState.textContent = 'Copy the selected friend invite link.'; }
      });
      if (typeof navigator.share === 'function') button('Share invite', tools, async () => {
        try { await navigator.share({ title: 'Add me on Evercraft', url: link }); }
        catch (error) { if (error.name !== 'AbortError') revealLink(); }
      });
    }
    if (coverage.friendLookup) {
      const form = node('form', null, add);
      const lookup = field(form, 'Friend code, link, or @username', { maxlength: 350, required: '', autocapitalize: 'none', autocomplete: 'off' });
      node('button', 'Preview profile', form, { type: 'submit', class: 'btn' });
      const camera = node('section', null, add, { class: 'social-scanner', hidden: '' });
      let scan;
      const stopCamera = () => { scan?.abort(); scan = undefined; camera.hidden = true; scanToggle.setAttribute('aria-expanded', 'false'); };
      const scanToggle = button('Scan friend QR', add, () => {
        if (scan) { stopCamera(); return; }
        scan = new AbortController();
        camera.hidden = false;
        scanToggle.setAttribute('aria-expanded', 'true');
        void scanFriendCamera({ video, signal: scan.signal, found(code) {
          stopCamera();
          lookup.value = code;
          friendState.textContent = 'Code scanned. Opening profile preview.';
          form.requestSubmit();
        }, failed(message) {
          stopCamera();
          friendState.textContent = message;
          lookup.focus();
        }});
      });
      scanToggle.setAttribute('aria-expanded', 'false');
      const video = node('video', null, camera, { autoplay: '', muted: '', playsinline: '', 'aria-label': 'Friend QR camera preview' });
      video.muted = true;
      button('Close camera', camera, () => { stopCamera(); scanToggle.focus(); });
      viewing.signal.addEventListener('abort', stopCamera, { once:true });
      window.addEventListener('pagehide', stopCamera, { signal:viewing.signal });
      document.addEventListener('visibilitychange', () => { if (document.hidden) stopCamera(); }, { signal:viewing.signal });
      add.addEventListener('toggle', () => { if (!add.open) stopCamera(); });
      const match = node('div', null, add, { class: 'social-friend-match', 'aria-live': 'polite' });
      form.addEventListener('submit', async event => {
        event.preventDefault();
        match.replaceChildren();
        node('p', 'Looking…', match);
        const value = lookup.value.trim();
        const exactCode = parseFriendInvite(value);
        const term = exactCode || (/^@?[a-z0-9_]{3,24}$/i.test(value) ? value : null);
        if (!term) { match.replaceChildren(); node('p', 'Enter an Evercraft friend code, link, or username.', match); return; }
        try {
          const person = await query('find', { q: term });
          if (request !== viewing || viewing.signal.aborted || value !== lookup.value.trim()) return;
          match.replaceChildren();
          node('p', person?.display_name || 'No matching profile.', match);
          if (person) renderActions(person, match, { code: exactCode || undefined });
          if (exactCode && exactCode === pendingInvite()) forgetInvite();
        } catch {
          if (request === viewing && !viewing.signal.aborted) { match.replaceChildren(); node('p', 'Couldn’t look up this friend. Try again.', match); }
        }
      });
      if (socialInvite) { add.open = true; lookup.value = socialInvite; form.requestSubmit(); }
    } else {
      node('p', 'Friend lookup is not available in this build.', add);
    }
    for (const [state, heading, empty] of [['incoming', 'Incoming requests', 'No incoming requests.'], ['friend', 'Your friends', 'No friends yet.'], ['outgoing', 'Sent requests', 'No pending sent requests.']]) {
      const group = node('section', null, content, { class: 'social-card social-friend-group' });
      const members = (people || []).filter(person => person.relationship === state);
      const groupTitle = node('h3', heading, group);
      node('span', String(members.length), groupTitle, { class: 'social-count', 'aria-label': members.length + ' entries' });
      list(members, group, (person, row) => {
        node('span', initials(person.display_name), row, { class: 'social-avatar social-avatar-small', 'aria-hidden': 'true' });
        button(person.display_name, row, () => void open('profile', person.id)).classList.add('social-person');
        renderActions(person, row);
      }, empty);
    }
  }
  async function showMessages(peer) {
    const started = request;
    const auth = accountSnapshot();
    const validCache = () => {
      const now = accountSnapshot();
      return auth?.state === 'signed-in' && now?.state === 'signed-in' && Number.isSafeInteger(auth.generation) && auth.generation === now.generation;
    };
    if (!peer) {
      const view = node('section', null, content, { class: 'social-card social-conversations', 'aria-label': 'Conversations' });
      const newMessage = button('New message', view, async () => {
        newMessage.disabled = true;
        try {
          const people = await query('friends');
          started.signal.throwIfAborted();
          const eligible = people.filter(person => person.relationship === 'friend');
          picker.replaceChildren();
          node('h3', 'Choose a friend', picker);
          list(eligible, picker, (person,row) => {
            button(person.display_name,row,() => { conversationScroll = dialog.scrollTop; void open('messages',person.id); });
          }, 'Add a friend to start a conversation.');
          if (!eligible.length) button('Go to Friends',picker,() => void open('friends'));
          picker.hidden = false;
        } catch {
          if (!started.signal.aborted) status.textContent = 'Couldn’t load your friends.';
        } finally { newMessage.disabled = false; }
      });
      newMessage.classList.add('social-primary');
      const picker = node('section', null, view, { class: 'social-message-picker', hidden: '' });
      const rows = node('div', null, view);
      const renderList = data => {
        rows.replaceChildren();
        if (!data.length) {
          const panel = node('section', null, rows, { class:'social-intro', 'data-state':'empty' });
          node('h3', 'No conversations yet.', panel);
          node('p', 'Start with someone from your Friends list.', panel, { class:'social-copy' });
          return;
        }
        list(data, rows, (thread,row) => {
          const count = Number(thread.unread_messages) || 0;
          const openThread = button('', row, () => { conversationScroll = dialog.scrollTop; void open('messages',thread.peer); });
          openThread.classList.add('social-conversation-row');
          node('span', initials(thread.display_name), openThread, { class:'social-avatar social-avatar-small','aria-hidden':'true' });
          const main = node('span', null, openThread, { class:'social-conversation-label' });
          node('strong', thread.display_name, main);
          node('span', conversationPreview(thread), main, { class:'social-snippet' });
          const meta = node('span', null, openThread, { class:'social-conversation-meta' });
          const time = timeLabel(thread.sent_at);
          if (time) node('time',time,meta,{ datetime:thread.sent_at });
          if (count > 0) node('span',count+' unread',meta,{ class:'social-count' });
        }, '');
      };
      const cached = messageMemory.list(auth);
      if (cached) { renderList(cached); dialog.scrollTop = conversationScroll; }
      try {
        const list = await query('messages');
        if (validCache()) messageMemory.writeList(auth,list);
        const y = cached ? dialog.scrollTop : conversationScroll;
        if(!cached||JSON.stringify(cached)!==JSON.stringify(list))renderList(list);
        dialog.scrollTop = y;
      } catch (error) {
        if (!cached || error.status === 401 || error.status === 403 || !validCache()) throw error;
        status.textContent = 'Offline or unavailable. Showing recent conversations.';
      }
      return;
    }
    const threadApi = params => api('/api/home-screen/social?' + new URLSearchParams({ view:'thread', peer, ...params }),null,started.signal);
    const cached = messageMemory.get(auth,peer);
    const box = messageMemory.outbox(auth,peer);
    let profile, items=[], more=false, mounted=false, working=false, refreshAfterAck=false, mutationVersion=0;
    let timeline, older, input, send, localStatus;
    const renderThread = ({ stickToBottom=false }={}) => {
      timeline.replaceChildren();
      const pending = box.visible(items);
      const rows = [...items,...pending.map(row=>({...row, optimistic:true}))];
      list(rows,timeline,(item,row)=>{
        row.dataset.sender = item.sender === peer ? 'friend' : 'self';
        node('strong', item.sender === peer ? profile.display_name : 'You', row);
        const time = timeLabel(item.sent_at);
        if (time) node('time', time, row, { datetime:item.sent_at });
        node('p', item.body, row);
        if (item.optimistic) {
          node('small', item.state==='pending' ? 'Sending…' : item.state==='sent' ? 'Sent' : 'Not sent', row, { class:'social-delivery', role:'status' });
          if (item.state==='error') button('Retry',row,()=>{const original=pending.find(x=>x.key===item.key);if(!working&&box.pending(original))void sendItem(original);});
        }
      },'Start the conversation.');
      if (stickToBottom) dialog.scrollTop = dialog.scrollHeight;
    };
    const mount = () => {
      if (mounted) return;
      mounted = true;
      const heading = node('section', null, content, { class: 'social-card social-thread-heading' });
      button('All messages', heading, () => void open('messages'));
      node('h3', profile.display_name, heading);
      localStatus = node('p', '', content, { role:'status',class:'social-thread-status' });
      older = button('Older messages', content, async () => {
        const first=items[0];
        if (!first||!more) return;
        const height=dialog.scrollHeight,y=dialog.scrollTop;
        older.disabled=true;
        try {
          const previous=await threadApi({before:first.sent_at,id:first.id});
          if (started.signal.aborted) return;
          items=[...previous.items,...items.filter(item=>!previous.items.some(row=>row.id===item.id))];
          more=previous.more;
          older.hidden=!more;
          renderThread();
          dialog.scrollTop=y+Math.max(0,dialog.scrollHeight-height);
        } catch { if (!started.signal.aborted) localStatus.textContent='Couldn’t load older messages. Try again.'; }
        finally { older.disabled=false; }
      });
      timeline=node('section',null,content,{class:'social-thread','aria-label':'Message history'});
      const form=node('form',null,content,{class:'social-card social-composer'});
      input=field(form,'Message',{maxlength:2000,required:'',rows:2},null,'textarea');
      send=node('button','Send',form,{type:'submit',class:'btn pri'});
      form.addEventListener('submit',event=>{
        event.preventDefault();
        if(working)return;
        if(navigator.onLine===false){localStatus.textContent='Offline. Reconnect to send.';return;}
        const optimistic=box.add(input.value);
        if(!optimistic){localStatus.textContent='Resolve pending messages before adding more.';return;}
        input.value='';
        void sendItem(optimistic);
      });
      button('Refresh messages',heading,()=>void refresh({stickToBottom:false}).catch(()=>{if(!started.signal.aborted)localStatus.textContent='Couldn’t refresh. Try again.';}));
      window.addEventListener('offline',()=>{localStatus.textContent='Offline. Reconnect to send or refresh.';},{signal:started.signal});
      window.addEventListener('online',()=>{
        localStatus.textContent='Connection restored. Refreshing…';
        if(!working) void refresh().then(()=>{if(!started.signal.aborted)localStatus.textContent='';}).catch(()=>{if(!started.signal.aborted)localStatus.textContent='Couldn’t refresh. Try again.';});
      },{signal:started.signal});
    };
    async function refresh({stickToBottom=false}={}){
      const thread=await threadApi();
      started.signal.throwIfAborted();
      const knownFirst=items.findIndex(item=>item.id===thread.items[0]?.id);
      items=(knownFirst>0?[...items.slice(0,knownFirst),...thread.items]:thread.items);
      if(knownFirst<=0)more=thread.more;
      if (validCache()) messageMemory.put(auth,peer,{profile,thread});
      older.hidden=!more;
      renderThread({stickToBottom});
    }
    async function sendItem(item) {
      working = true;
      mutationVersion++;
      send.disabled = true;
      localStatus.textContent = '';
      renderThread({stickToBottom:true});
      try {
        const result = await api('/api/home-screen/social?view=thread',{operation:'send',peer,body:item.body,id:item.key},started.signal);
        box.complete(item,result.data);
        if(started.signal.aborted)return;
        renderThread({stickToBottom:true});
        try{await refresh({stickToBottom:true});refreshAfterAck=false;}
        catch {refreshAfterAck=true;if(!started.signal.aborted)localStatus.textContent='Sent. Refresh to update the thread.';}
      } catch(error) {
        box.failed(item);
        if (started.signal.aborted) return;
        if (error.status===401||error.status===403) {
          messageMemory.clear();
          box.clear();items=[];
          void open('messages',peer);
          return;
        }
        localStatus.textContent='Couldn’t confirm delivery. Retry sends the same message once.';
        renderThread({stickToBottom:true});
      } finally {
        working=false;
        send.disabled=false;
      }
    }
    if (cached) {
      profile=cached.profile;items=cached.thread.items;more=cached.thread.more;
      mount();older.hidden=!more;
      renderThread({stickToBottom:true});
    }
    try {
      const [freshProfile,thread]=await Promise.all([(coverage.peerProfile?query('profile',{peer}):query('friends').then(people=>people.find(person=>person.id===peer))),threadApi()]);
      started.signal.throwIfAborted();
      if(freshProfile?.relationship!=='friend'){
        messageMemory.drop(auth,peer);box.clear();content.replaceChildren();
        intro('messages','restricted','This conversation isn’t available. You can message people on your Friends list.');return;
      }
      profile=freshProfile;
      if (!working && mutationVersion===0) { items=thread.items;more=thread.more; }
      mount();
      if(validCache()&&mutationVersion===0)messageMemory.put(auth,peer,{profile,thread});
      older.hidden=!more;
      renderThread({stickToBottom:!cached||refreshAfterAck});
      const unread=items.filter(item=>item.sender===peer&&!item.read_at).map(item=>item.id);
      if(unread.length)void api('/api/home-screen/social?view=thread',{operation:'read',peer,ids:unread},started.signal).catch(()=>{});
    } catch(error) {
      if (!cached || error.status===401||error.status===403||!validCache()){messageMemory.drop(auth,peer);box.clear();throw error;}
      localStatus.textContent='Offline or unavailable. Showing recent messages.';
    }
  }
  async function showInbox(offset) {
    const start = Number(offset) || 0;
    const events = await query('inbox', { offset: start });
    if (!events.length && start === 0) { intro('inbox', 'empty', 'New friend requests, message alerts, and reminders will appear here.'); return; }
    const timeline = node('section', null, content, { class: 'social-card social-timeline', 'aria-label': 'Recent activity' });
    if (events.some(event => !event.read_at)) button('Mark all read', timeline, () => void write({ operation: 'read-inbox' }, () => open('inbox', start)));
    list(events.slice(0, 30), timeline, (event, row) => {
      row.classList.add('social-event');
      if (!event.read_at) row.dataset.unread = 'true';
      const kind = { friend_request: 'Friend request', friend_accepted: 'Friend accepted', message: 'Message', release: 'Release reminder' }[event.kind];
      button((event.read_at ? '' : 'Unread: ') + (kind || 'Notification'), row, () => void write(
        { operation: 'read-inbox', kind: event.kind, subject: event.subject_id },
        () => event.kind === 'message' && event.actionable && event.actor_id ? open('messages', event.actor_id)
          : event.kind.startsWith('friend_') ? open('friends') : open('inbox', start)));
      node('span', event.title, row);
    }, 'No alerts on this page.');
    if (start > 0) button('Newer', content, () => void open('inbox', start - 30));
    if (events?.length > 30 && start < 3000) button('Older', content, () => void open('inbox', start + 30));
  }
  async function open(view, detail) {
    if (!views.has(view)) return;
    request?.abort();
    const started = new AbortController();
    request = started;
    currentView = view;
    currentDetail = detail;
    if (view === 'friends' && formatFriendCode(detail)) rememberInvite(detail);
    if (!dialog.open && !location.hash.startsWith('#/account-')) priorHash = location.hash;
    const failed = location.hash === hash(view) + '/sign-in-failed';
    try { localStorage.setItem(resumeKey, view); } catch {}
    history.replaceState(history.state, '', failed ? hash(view) + '/sign-in-failed' : hash(view));
    title.textContent = views.get(view);
    dialog.dataset.view = view;
    nav.hidden = view === 'profile';
    for (const item of nav.querySelectorAll('button')) item.setAttribute('aria-current', String(item.dataset.view === view));
    content.replaceChildren();
    if (!dialog.open) { dialog.showModal(); title.focus({ preventScroll: true }); }
    syncViewport();
    dialog.scrollTop = 0;
    content.setAttribute('aria-busy', 'true');
    status.textContent = 'Loading ' + views.get(view) + '…';
    try {
      await ({ profile: showProfile, friends: showFriends, messages: showMessages, inbox: showInbox }[view])(detail);
      if (!started.signal.aborted) {
        if (!status.textContent.startsWith('Offline or unavailable')) status.textContent = '';

      }
    } catch (error) {
      if (started.signal.aborted) return;
      content.replaceChildren();
      if (error.status === 401) {
        status.textContent = failed ? 'Google sign-in didn’t finish. Please try again.' : '';
        const panel = intro(view, 'signed-out');
        const signIn = button('Go to app sign-in', panel, () => {
          // The app owns the real sign-in. This only supplies the current in-app destination.
          const handoff = new CustomEvent('evercraft:app-sign-in-request', {
            cancelable: true, detail: { returnTo: hash(view) },
          });
          if (window.dispatchEvent(handoff)) status.textContent = 'App sign-in isn’t connected to this preview yet.';
        });
        signIn.classList.add('social-primary');
      } else {
        status.textContent = '';
        const restricted = error.status === 403;
        const panel = intro(view, restricted ? 'restricted' : 'error', restricted
          ? 'Social access is currently restricted. Your decks are still available.'
          : 'Try again when your connection is back. Your decks are unchanged.');
        button('Try again', panel, () => void open(view, detail));
      }
    } finally {
      if (request === started && !started.signal.aborted) content.removeAttribute('aria-busy');
    }
  }
  for (const [view, label] of views) {
    if (view === 'profile') continue;
    const item = button(label, nav, () => void open(view));
    item.dataset.view = view;
    const icon = node('span', presentation[view].art, item, { class: 'social-tab-mark', 'aria-hidden': 'true' });
    item.prepend(icon);
  }
  document.addEventListener('click', event => {
    if (!(event.target instanceof Element)) return;
    const designated = event.target.closest('[data-staging-social]')?.dataset.stagingSocial;
    const view = designated;
    if (!view || !views.has(view)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    event.target.closest('.drawer')?.querySelector('button[data-a=closedrawer]')?.click();
    void open(view);
  }, true);
  dialog.addEventListener('close', () => {
    request?.abort();
    content.replaceChildren();
    try { localStorage.removeItem(resumeKey); } catch {}
    forgetInvite();
    history.replaceState(history.state, '', priorHash || '#/home');
  });
  window.addEventListener('pageshow', () => {
    const invite = parseFriendInvite(location.href);
    if (invite) { void open('friends', invite); return; }
    let view = /^#\/account-([a-z]+)(?:\/sign-in-failed)?$/.exec(location.hash)?.[1];
    if (!view && location.hash === '#/home') {
      try { view = localStorage.getItem(resumeKey); } catch {}
    }
    if (views.has(view)) void open(view);
  });
})();
