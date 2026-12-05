import { privateSocialWarm } from './social-warm.mjs';
import { observeAccountProfile } from './profile-account.mjs';
import { friendInviteLink, formatFriendCode, parseFriendInvite, scanFriendCamera } from './friend-invite.mjs';
import { conversationPreview, privateThreadMemory, timeLabel } from './message-interaction.mjs';
import { pagesClient } from '../pages-client.mjs';
import { installedSocialTransport, targetCoverage } from './installed-transport.mjs';
(() => {
  const appURL = 'https://evercrafting.github.io/evercraft-prototype/';
  if (location.origin !== 'https://evercrafting.github.io' || location.pathname !== '/evercraft-prototype/') return;
  const broker = pagesClient({browser:window,appURL,brokerURL:'https://evercraft-owner-social.evercraft-app.workers.dev',authorizationURL:'https://evercraft-owner-social.evercraft-app.workers.dev',authorizationPath:'/auth/pages-social'});
  const {api: transport, coverage} = installedSocialTransport({client:broker,coverage:targetCoverage});
  const views = new Map([['profile', 'Profile'], ['friends', 'Friends'], ['messages', 'Messages']]);
  const presentation = {
    profile: { eyebrow: 'Your identity', heading: 'Make it yours', copy: 'Set your display name, bio, and accent. Your decks stay on this device.', empty: 'This profile isn’t available.' },
    friends: { eyebrow: 'Your circle', heading: 'Find your people', copy: 'Add someone by friend code or username and manage incoming and sent requests.', empty: 'No friends yet.' },
    messages: { eyebrow: 'Conversations', heading: 'Keep the conversation going', copy: 'Read and send private messages with people you’ve added as friends.', empty: 'No conversations yet.' },
  };
  const sectionArt = {
    profile:'<circle cx="12" cy="8" r="3"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/>',
    friends:'<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-4m-2-11a4 4 0 0 1 0 8"/><circle cx="9" cy="8" r="4"/>',
    messages:'<path d="M20 11.5a8 8 0 0 1-8 8H4l1.7-3.4A8 8 0 1 1 20 11.5Z"/>',
  };
  function sectionIcon(holder, view) {
    holder.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + sectionArt[view] + '</svg>';
    return holder;
  }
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
  dialog.className = 'evercraft-social-screen';
  dialog.setAttribute('aria-labelledby', 'staging-friends-title');
  dialog.innerHTML = `<div class="social-shell">
    <header class="social-header"><div class="social-header-inner">
      <button type="button" class="social-exit btn" data-social-exit aria-label="Back to Evercraft"><span aria-hidden="true">‹</span> <span>Evercraft</span></button>
      <div class="social-heading"><p class="social-kicker">Evercraft</p><h2 id="staging-friends-title" tabindex="-1">Social</h2></div>
      <button class="btn social-threads-back" type="button" data-social-threads-back hidden>All messages</button>
    </div><nav aria-label="Social sections"></nav></header>
    <div class="social-scrollbox"><main class="social-reading-column">
      <p role="status" class="social-status"></p><div class="account-body"></div>
    </main></div>
  </div>`;
  document.body.append(dialog);
  const title = dialog.querySelector('h2');
  const nav = dialog.querySelector('nav');
  const status = dialog.querySelector('[role=status]');
  const content = dialog.querySelector('.account-body');
  const scrollbox = dialog.querySelector('.social-scrollbox');
  const exitButton = dialog.querySelector('[data-social-exit]');
  const threadsBack = dialog.querySelector('[data-social-threads-back]');
  let request, currentView, currentDetail, priorHash, originFocus, writeBusy = false;
  let preserveRouteOnClose = false;
  let lastEntry = null;
  const entryMarker = 'evercraftSocialEntry';
  const socialRoute = /^#\/account-(profile|friends|messages|inbox)(?:\/sign-in-failed)?$/;
  const safeRoute = route => /^#\/[\w][^\s]*$/.test(route||'')&&!route.startsWith('#/account-') ? route : '#/home';
  let conversationScroll = 0, conversationAnchor = null;
  const messageMemory = privateThreadMemory(6,Date.now,90_000);
  const viewWarm = privateSocialWarm();
  const accountSnapshot = () => window.EvercraftAccount?.snapshot?.();
  const cacheProfilePath = '/api/home-screen/social?view=profile';
  const readable = () => viewWarm.sync(accountSnapshot());
  const cacheGet = key => viewWarm.get(accountSnapshot(), key);
  function invalidateWarm() {viewWarm.clear();messageMemory.clear();}
  async function api(path, payload, signal) {
    const epoch=accountSnapshot();
    try {
      const result=await transport(path,payload,signal);
      signal?.throwIfAborted();
      if(epoch?.state==='signed-in'&&(accountSnapshot()?.state!=='signed-in'||accountSnapshot().generation!==epoch.generation))throw new DOMException('Account changed','AbortError');
      if(payload?.operation==='friend'||payload?.operation==='profile')invalidateWarm();
      if(!payload&&path===cacheProfilePath&&result?.data?.relationship==='self'&&epoch?.state==='signed-in')viewWarm.put(epoch,'profile:self',result.data);
      return result;
    } catch(error) {
      const next=accountSnapshot();
      if((error.status===401||error.status===403)&&!signal?.aborted&&epoch?.state==='signed-in'&&next?.state==='signed-in'&&next.generation===epoch.generation&&viewWarm.deny(next)){
        messageMemory.clear();
        // Nothing from a denied verification remains visible, even if another
        // panel or the bell was responsible for discovering the denial.
        const viewed=request;
        queueMicrotask(()=>{
          window.dispatchEvent(new Event('evercraft:social-read-denied'));
          if(dialog.open&&request===viewed)void open(currentView,currentDetail,error);
        });
      }
      throw error;
    }
  }
  observeAccountProfile({api,snapshot:accountSnapshot,warm:()=>cacheGet('profile:self')});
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
    viewWarm.sync(next);
    if (changed) {
      conversationScroll = 0;
      conversationAnchor = null;
      if (dialog.open && currentView) {
        request?.abort();
        void open(currentView, currentDetail);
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
    const stamp = sectionIcon(node('span', null, panel, { class: 'social-stamp', 'aria-hidden': 'true' }), view);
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
    const auth=accountSnapshot();
    if (auth?.state === 'signed-out') throw Object.assign(Error('Sign in to Evercraft'), {status:401});
    const value = await api('/api/home-screen/social?' + new URLSearchParams({ view, ...params }), null, signal);
    signal?.throwIfAborted();
    const key=view==='friends'||view==='own-code'?view:view==='profile'?(params.peer?'profile:'+params.peer:'profile:self'):null;
    if(key&&auth?.state==='signed-in')viewWarm.put(auth,key,value.data);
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
          window.dispatchEvent(new Event('evercraft:social-action-saved'));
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
    const viewed=request;
    const key=peer?'profile:'+peer:'profile:self';
    const cached=cacheGet(key);
    const section=node('div',null,content);
    const fetchProfile = async()=>peer && !coverage.peerProfile
      ? ((await query('friends')).find(person => person.id === peer) || null)
      : await query('profile', peer ? { peer } : {});
    if(cached){status.textContent='';renderProfile(cached,section);}
    let profile;
    try {profile=await fetchProfile();}
    catch(error){
      if(viewed.signal.aborted||!cached||!readable()||error.status===401||error.status===403)throw error;
      status.textContent='Offline or unavailable. Showing the recent profile.';return;
    }
    if(viewed.signal.aborted)return;
    if(cached&&JSON.stringify(cached)===JSON.stringify(profile))return;
    section.replaceChildren();
    renderProfile(profile,section);
  }
  function renderProfile(profile, mount) {
    if (!profile) { intro('profile', 'empty', 'No profile details are available here.'); return; }
    const card = node('section', null, mount, { class: 'social-card social-profile' });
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
    const initialFriends=cacheGet('friends'), initialCode=cacheGet('own-code');
    // Own-code can stall independently; never block friend rows or lookup.
    const peopleLoad=query('friends');
    const codeLoad=coverage.friendCode ? query('own-code') : null;
    const alert = invite && typeof invite==='object' && invite.fromAlert===true ? invite : null;
    const socialInvite = alert ? null : formatFriendCode(invite) || pendingInvite();
    const add = node('details', null, content, { class: 'social-card social-add' });
    node('summary', 'Add a friend', add);
    const friendState = node('p', '', add, { class: 'social-copy', role: 'status' });
    const sharing=node('div',null,add);
    function renderCode(code, waiting=false){
      const ownerCode=formatFriendCode(code);
      const link=ownerCode ? friendInviteLink(ownerCode) : null;
      sharing.replaceChildren();
      if(!link){node('p', waiting?'Loading your friend code…':'Your friend code is unavailable. You can still find someone.',sharing,{class:'social-copy'});return;}
      node('h3', 'Share my code', sharing, { class:'social-add-heading' });
      const own = node('p', 'Your friend code ', sharing, { class: 'social-copy' });
      node('code', ownerCode.match(/.{4}/g).join('-'), own);
      const tools = node('div', null, sharing, { class: 'social-friend-tools' });
      const qr = node('section', null, sharing, { class: 'social-qr', hidden: '' });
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
      const share = node('input', null, sharing, { readonly: '', hidden: '', 'aria-label': 'Your friend invite link' });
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
    if(codeLoad){
      renderCode(initialCode,!initialCode);
      void codeLoad.then(code=>{
        if(!viewing.signal.aborted&&code!==initialCode)renderCode(code);
      }).catch(error=>{
        if(!viewing.signal.aborted&&!initialCode&&error.status!==401&&error.status!==403)renderCode(null);
      });
    }
    if (coverage.friendLookup) {
      node('h3', 'Find someone', add, { class:'social-add-heading' });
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
    const groups=node('div',null,content,{class:'social-friend-groups'});
    let shown;
    function renderPeople(people){
      groups.replaceChildren();
      shown=people;
      const active=alert&&document.activeElement;
      for (const [state, heading, empty] of [['incoming', 'Incoming requests', 'No incoming requests.'], ['friend', 'Your friends', 'No friends yet.'], ['outgoing', 'Sent requests', 'No pending sent requests.']]) {
      const group = node('section', null, groups, { class: 'social-card social-friend-group' });
      const members = (people || []).filter(person => person.relationship === state);
      const groupTitle = node('h3', heading, group, state==='incoming' ? {tabindex:'-1'} : {});
      let focus = groupTitle;
      node('span', String(members.length), groupTitle, { class: 'social-count', 'aria-label': members.length + ' entries' });
      list(members, group, (person, row) => {
        node('span', initials(person.display_name), row, { class: 'social-avatar social-avatar-small', 'aria-hidden': 'true' });
        const profile = button(person.display_name, row, () => void open('profile', person.id));
        profile.classList.add('social-person');
        if (state==='incoming' && alert?.peer===person.id) focus=profile;
        renderActions(person, row);
      }, empty);
      if (state==='incoming' && alert) requestAnimationFrame(()=>{
        if (viewing.signal.aborted || !focus.isConnected || !dialog.open || (active && active!==title && active.isConnected && content.contains(active))) return;
        focus.focus({preventScroll:true});
        focus.scrollIntoView({block:'nearest',inline:'nearest'});
      });
      }
    }
    if(initialFriends){status.textContent='';renderPeople(initialFriends);}
    try {
      const people=await peopleLoad;
      if(!viewing.signal.aborted&&JSON.stringify(shown)!==JSON.stringify(people))renderPeople(people);
    } catch(error) {
      if(viewing.signal.aborted||!initialFriends||!readable()||error.status===401||error.status===403)throw error;
      status.textContent='Offline or unavailable. Showing recent friends.';
    }
  }
  async function showMessages(peer) {
    const started = request;
    const auth = accountSnapshot();
    const validCache = () => {
      if(!readable())return false;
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
            button(person.display_name,row,() => { conversationScroll = scrollbox.scrollTop; conversationAnchor = null; void open('messages',person.id); });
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
          const openThread = button('', row, () => {
            conversationScroll = scrollbox.scrollTop;
            conversationAnchor = { peer:thread.peer, top:openThread.getBoundingClientRect().top-scrollbox.getBoundingClientRect().top };
            void open('messages',thread.peer);
          });
          openThread.dataset.socialPeer = thread.peer;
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
      const restoreList = (fallback, anchor) => {
        const row = anchor && [...rows.querySelectorAll('[data-social-peer]')].find(el => el.dataset.socialPeer===anchor.peer);
        scrollbox.scrollTop = row
          ? scrollbox.scrollTop + row.getBoundingClientRect().top - scrollbox.getBoundingClientRect().top - anchor.top
          : fallback;
      };
      const cached = readable() ? messageMemory.list(auth) : undefined;
      if (cached) { status.textContent = ''; renderList(cached); restoreList(conversationScroll, conversationAnchor); }
      try {
        const list = await query('messages');
        if (validCache()) messageMemory.writeList(auth,list);
        const y = cached ? scrollbox.scrollTop : conversationScroll;
        status.textContent = '';
        if(!cached||JSON.stringify(cached)!==JSON.stringify(list)) {
          // A slower refresh must not yank the list back if the viewer already scrolled.
          const parked = !cached || Math.abs(y-conversationScroll)<=2;
          renderList(list);
          restoreList(y, parked ? conversationAnchor : null);
        }
      } catch (error) {
        if (!cached || error.status === 401 || error.status === 403 || !validCache()) throw error;
        status.textContent = 'Offline or unavailable. Showing recent conversations.';
      }
      return;
    }
    const threadApi = params => api('/api/home-screen/social?' + new URLSearchParams({ view:'thread', peer, ...params }),null,started.signal);
    const cached = readable() ? messageMemory.get(auth,peer) : undefined;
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
      if (stickToBottom) scrollbox.scrollTop = scrollbox.scrollHeight;
    };
    const mount = () => {
      if (mounted) return;
      mounted = true;
      const heading = node('section', null, content, { class: 'social-card social-thread-heading' });

      node('h3', profile.display_name, heading);
      localStatus = node('p', '', content, { role:'status',class:'social-thread-status' });
      older = button('Older messages', content, async () => {
        const first=items[0];
        if (!first||!more) return;
        const height=scrollbox.scrollHeight,y=scrollbox.scrollTop;
        older.disabled=true;
        try {
          const previous=await threadApi({before:first.sent_at,id:first.id});
          if (started.signal.aborted) return;
          items=[...previous.items,...items.filter(item=>!previous.items.some(row=>row.id===item.id))];
          more=previous.more;
          older.hidden=!more;
          renderThread();
          scrollbox.scrollTop=y+Math.max(0,scrollbox.scrollHeight-height);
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
  // Notifications are mounted in the regular app bell. Broker data stays in memory
  // for the current verified generation only; no alert or read state is persisted here.
  const contactId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const alertNames = { friend_request:'Friend request', friend_accepted:'Friend accepted', message:'Message', release:'Release reminder' };
  const bell = () => document.querySelector('.notify-bell[data-social-alerts]');
  const area = () => document.querySelector('.notification-sheet [data-social-notifications]');
  let activity, activityStamp=0, activityRead, activityWrite;
  const currentSession = () => {
    const snap=accountSnapshot();
    return snap?.state==='signed-in' && Number.isSafeInteger(snap.generation) ? snap.generation : null;
  };
  const showBadge = unread => window.dispatchEvent(new CustomEvent('evercraft:social-notifications-changed',{detail:{unread}}));
  const noteActivity = message => {
    const status=area()?.querySelector('[role=status]');
    if(status){status.hidden=!message;status.textContent=message||'';}
  };
  function clearActivity() {
    activityRead?.abort();activityWrite?.abort();
    activityRead=activityWrite=undefined;
    activity=undefined;activityStamp=0;
    renderActivity();
  }
  function renderActivity() {
    const generation=currentSession();
    const rows=bell() && generation!==null && activity?.generation===generation ? activity.rows : [];
    const list=area()?.querySelector('ul');
    if (list) {
      list.replaceChildren();
      list.hidden=!rows.length;
      for (const alert of rows) {
        const item=node('li',null,list,{class:alert.read_at?'notify-row':'notify-row unread'});
        const action=button('',item,()=>void chooseActivity(alert,generation));
        action.disabled=Boolean(activityWrite);
        node('span',alert.kind==='message'?'•':'◦',action,{class:'notify-row-icon','aria-hidden':'true'});
        const copy=node('span',null,action,{class:'notify-row-copy'});
        const meta=node('span',null,copy,{class:'notify-row-meta'});
        node('span',alertNames[alert.kind]||'Social activity',meta,{class:'notify-row-type'});
        node('span','Unread',meta,{class:'notify-unread-label'+(alert.read_at?' is-read':'')});
        node('b',alert.title||alertNames[alert.kind]||'Account notification',copy);
        if (alert.kind==='friend_request') node('small','Open incoming requests to respond.',copy);
        if (alert.kind==='message' && alert.actionable) node('small','Open in Messages.',copy);
      }
    }
    showBadge(rows.some(row=>!row.read_at));
  }
  async function refreshActivity(force=false) {
    const generation=currentSession();
    if (!bell() || generation===null) { clearActivity(); noteActivity(''); return; }
    if (activityRead) { if (force) renderActivity(); return; }
    if (!force && activity?.generation===generation && Date.now()-activityStamp < 20000) { renderActivity(); return; }
    const check = activityRead = new AbortController();
    try {
      const {data}=await api('/api/home-screen/social?view=inbox',null,check.signal);
      if(check.signal.aborted || currentSession()!==generation) return;
      activity = {generation,rows:Array.isArray(data)?data.slice(0,30):[]}; activityStamp=Date.now();
      noteActivity('');
      renderActivity();
    } catch(error) {
      if(check.signal.aborted || currentSession()!==generation) return;
      activity=undefined;
      renderActivity();
      noteActivity(error?.status===401 || error?.status===403 ? '' : 'Social alerts couldn’t load. Other notifications are still available.');
    } finally { if(activityRead===check)activityRead=undefined; }
  }
  async function chooseActivity(alert,generation) {
    if (activityWrite || currentSession()!==generation || !bell()) return;
    const sheet=area()?.closest('.notification-sheet');
    if(!sheet) return;
    const control = activityWrite = new AbortController();
    const actor=typeof alert.actor_id==='string' && contactId.test(alert.actor_id) ? alert.actor_id : null;
    let destination;
    noteActivity('Opening notification…');
    renderActivity();
    try {
      if(alert.kind==='friend_request') destination=['friends',{fromAlert:true,peer:actor}];
      else if(alert.kind==='friend_accepted') destination=['friends'];
      else if(alert.kind==='message' && alert.actionable===true && actor) {
        const {data}=await api('/api/home-screen/social?view=friends',null,control.signal);
        if (control.signal.aborted || currentSession()!==generation) return;
        if(Array.isArray(data) && data.some(p=>p.id===actor && p.relationship==='friend')) destination=['messages',actor];
      }
      if(!alert.read_at && typeof alert.subject_id==='string' && contactId.test(alert.subject_id)) {
        try {
          await api('/api/home-screen/social',{operation:'read-inbox',kind:alert.kind,subject:alert.subject_id},control.signal);
          if(control.signal.aborted || currentSession()!==generation) return;
          alert.read_at=new Date().toISOString();
        } catch(e) { if(control.signal.aborted || currentSession()!==generation) return; if(!destination) throw e; }
      }
      if(control.signal.aborted || currentSession()!==generation) return;
      if(destination && sheet.isConnected && area()?.closest('.notification-sheet')===sheet) {
        const source=bell();
        sheet.querySelector('[data-a=closesheet]')?.click();
        if(!dialog.open) originFocus=source;
        void open(...destination);
      } else noteActivity(alert.kind==='message' ? 'This conversation is no longer available.' : '');
      activityStamp=0;
    } catch { if(!control.signal.aborted && currentSession()===generation) noteActivity('Couldn’t open this notification. Try again.'); }
    finally {
      if(activityWrite===control){activityWrite=undefined;renderActivity();}
    }
  }
  window.addEventListener('evercraft:social-read-denied',clearActivity);
  window.addEventListener('evercraft:notifications-open',()=>{
    noteActivity('');
    renderActivity();
    void refreshActivity(true);
  });
  window.addEventListener('evercraft:notifications-mark-all',async()=>{
    const generation=currentSession();
    if(activityWrite || generation===null || !bell() || !activity?.rows.some(row=>!row.read_at)) return;
    const control=activityWrite=new AbortController();
    try {
      await api('/api/home-screen/social',{operation:'read-inbox'},control.signal);
      if(!control.signal.aborted && currentSession()===generation) {
        for(const row of activity?.rows||[]) row.read_at ||= new Date().toISOString();
        activityStamp=0;
      }
    } catch { if(!control.signal.aborted && currentSession()===generation) noteActivity('Couldn’t mark Social alerts read. Other notifications are unchanged.'); }
    finally { if(activityWrite===control){activityWrite=undefined;renderActivity();} }
  });
  window.addEventListener('evercraft:account-changed',()=>{
    if(activity?.generation!==currentSession() || currentSession()===null) clearActivity();
    if(currentSession()!==null) void refreshActivity();
  });
  window.addEventListener('focus',()=>void refreshActivity());
  window.addEventListener('pageshow',()=>{ if(currentSession()!==null)void refreshActivity(); });
  window.addEventListener('load',()=>{ if(currentSession()!==null)void refreshActivity(); },{once:true});
  window.addEventListener('evercraft:social-action-saved',()=>{ if(currentSession()!==null)void refreshActivity(true); });
  async function open(view, detail, verificationError) {
    if (!views.has(view)) return;
    request?.abort();
    const started = new AbortController();
    request = started;
    currentView = view;
    currentDetail = detail;
    if (view === 'friends' && typeof detail==='string' && formatFriendCode(detail)) rememberInvite(detail);
    const starting = !dialog.open;
    const failed = location.hash === hash(view) + '/sign-in-failed';
    const to = failed ? hash(view) + '/sign-in-failed' : hash(view);
    const marked = history.state?.[entryMarker];
    if (starting) {
      priorHash = safeRoute(marked?.back || location.hash);
      lastEntry = marked || null;
    }
    try { localStorage.setItem(resumeKey, view); } catch {}
    // One system-history entry on deliberate entry. Internal tabs share it;
    // auth/deep links already own their current history entry.
    if (starting && originFocus && !location.hash.startsWith('#/account-')) {
      lastEntry={back:priorHash};
      history.pushState({...history.state,[entryMarker]:lastEntry},'',to);
    } else if (location.hash!==to) {
      history.replaceState(history.state,'',to);
    }
    title.textContent = view === 'profile' ? 'Profile' : 'Social';
    dialog.dataset.view = view;
    dialog.dataset.thread = String(view==='messages' && Boolean(detail));
    nav.hidden = view === 'profile' || dialog.dataset.thread==='true';
    threadsBack.hidden = dialog.dataset.thread!=='true';
    for (const item of nav.querySelectorAll('button')) item.setAttribute('aria-current', String(item.dataset.view === view));
    content.replaceChildren();
    if (!dialog.open) { dialog.showModal(); title.focus({ preventScroll: true }); }
    syncViewport();
    scrollbox.scrollTop = 0;
    content.setAttribute('aria-busy', 'true');
    status.textContent = 'Loading ' + views.get(view) + '…';
    try {
      if(verificationError)throw verificationError;
      await ({ profile: showProfile, friends: showFriends, messages: showMessages }[view])(detail);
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
          if (window.dispatchEvent(handoff)) status.textContent = 'App sign-in isn’t available right now. Return to Evercraft and try again.';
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
    const icon = sectionIcon(node('span', null, item, { class: 'social-tab-mark', 'aria-hidden': 'true' }), view);
    item.prepend(icon);
  }
  document.addEventListener('click', event => {
    if (!(event.target instanceof Element)) return;
    const entry = event.target.closest('[data-staging-social]');
    const view = entry?.dataset.stagingSocial;
    if (!view || !views.has(view)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if(!dialog.open)originFocus=entry;
    entry.closest('.drawer')?.querySelector('button[data-a=closedrawer]')?.click();
    void open(view);
  }, true);
  function restoreFocus() {
    const target=originFocus;
    originFocus=null;
    requestAnimationFrame(()=>{
      (target?.isConnected ? target : document.querySelector('[data-a=drawer]') || document.querySelector('a[href="#/home"]'))?.focus({preventScroll:true});
    });
  }
  const closeSocial = () => { if(dialog.open)dialog.close(); };
  exitButton.addEventListener('click',closeSocial);
  threadsBack.addEventListener('click',()=>{ void open('messages'); title.focus({preventScroll:true}); });
  dialog.addEventListener('cancel',event=>{event.preventDefault();closeSocial();});
  dialog.addEventListener('close', () => {
    request?.abort();
    content.replaceChildren();
    try { localStorage.removeItem(resumeKey); } catch {}
    forgetInvite();
    const back = priorHash || '#/home';
    const marked = history.state?.[entryMarker];
    const moveBack = !preserveRouteOnClose && marked && lastEntry && location.hash.startsWith('#/account-');
    if (moveBack) {
      // A browser Back also returns to the existing entry, rather than a
      // replacement or another copy of the Home page.
      window.addEventListener('popstate', restoreFocus, {once:true});
      history.back();
    } else {
      if(!preserveRouteOnClose && location.hash.startsWith('#/account-')){
        const rest={...history.state};delete rest[entryMarker];history.replaceState(rest,'',safeRoute(back));
      }
      restoreFocus();
    }
    preserveRouteOnClose=false;
    lastEntry=null;
    priorHash=null;
  });
  function followBrowserRoute() {
    const invite = parseFriendInvite(location.href);
    if (invite) { if(!dialog.open || currentView!=='friends')void open('friends',invite); return; }
    const view=socialRoute.exec(location.hash)?.[1];
    if (view==='inbox') {
      // Existing saved links land in the one regular-app Notifications bell.
      history.replaceState(history.state,'','#/home');
      window.dispatchEvent(new Event('hashchange'));
      const openBell=()=>document.querySelector('.notify-bell')?.click();
      if(document.querySelector('.notify-bell')) openBell();
      else window.addEventListener('load',openBell,{once:true});
    } else if (view==='profile'&&!dialog.open) {
      // Older self-account deep links and the app OAuth return still work,
      // but the destination is the original in-app Profile, not Social.
      location.hash='#/profile';
    } else if (views.has(view)) {
      if(!dialog.open||view!==currentView)void open(view);
    } else if(dialog.open) {
      preserveRouteOnClose=true;
      closeSocial();
    }
  }
  window.addEventListener('popstate',followBrowserRoute);
  window.addEventListener('hashchange',followBrowserRoute);
  window.addEventListener('pageshow',()=>{
    followBrowserRoute();
    if(!dialog.open&&location.hash==='#/home'){
      let view;
      try{view=localStorage.getItem(resumeKey);}catch{}
      if(views.has(view))void open(view);
    }
  });
})();
