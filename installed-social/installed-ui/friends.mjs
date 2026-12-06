import { observeAccountProfile } from './profile-account.mjs?v=social-v2-1';
import { friendInviteLink, formatFriendCode, parseFriendInvite, scanFriendCamera } from './friend-invite.mjs';
import { conversationPreview, privateThreadMemory, timeLabel } from './message-interaction.mjs';
import { pagesClient } from '../pages-client.mjs?v=account-entry1';
import { installedSocialTransport, targetCoverage } from './installed-transport.mjs';
(() => {
  const appURL = 'https://evercrafting.github.io/evercraft-prototype/';
  if (location.origin !== 'https://evercrafting.github.io' || location.pathname !== '/evercraft-prototype/') return;
  const broker = pagesClient({browser:window,appURL,brokerURL:'https://evercraft-owner-social.evercraft-app.workers.dev',authorizationURL:'https://evercraft-owner-social.evercraft-app.workers.dev',authorizationPath:'/auth/pages-social'});
  const {api, coverage} = installedSocialTransport({client:broker,coverage:targetCoverage});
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
  let request, currentView, currentDetail, priorHash, originFocus, writeBusy = false;
  let preserveRouteOnClose = false;
  let lastEntry = null;
  const entryMarker = 'evercraftSocialEntry';
  const friendPanelMarker = 'evercraftFriendPanel';
  const messagePanelMarker = 'evercraftMessagePanel';
  const messageDrafts = new Map();
  let linkedMessageTrail=false, messageNextView=null;
  let friendReturn = null;
  const panelFor = detail => detail?.fromAlert || detail?.panel==='requests' ? 'requests' :
    detail?.panel==='add' || typeof detail==='string' ? 'add' : null;
  const socialRoute = /^#\/account-(profile|friends|messages|inbox)(?:\/sign-in-failed)?$/;
  const safeRoute = route => /^#\/[\w][^\s]*$/.test(route||'')&&!route.startsWith('#/account-') ? route : '#/home';
  let conversationScroll = 0, conversationAnchor = null, conversationFilter = '', restoreConversationFocus = false;
  const messageMemory = privateThreadMemory();
  const accountSnapshot = () => window.EvercraftAccount?.snapshot?.();
  observeAccountProfile({api,snapshot:accountSnapshot});
  let lastAccount = accountSnapshot();
  const syncViewport = () => {
    if (dialog.open && window.visualViewport?.height) dialog.style.setProperty('--social-safe-height', Math.floor(window.visualViewport.height)+'px');
  };
  window.visualViewport?.addEventListener('resize',syncViewport);
  window.addEventListener('evercraft:account-changed', () => {
    const next = accountSnapshot();
    const lastVerifiedState=lastAccount?.state;
    const changed = lastVerifiedState !== next?.state || lastAccount?.generation !== next?.generation;
    lastAccount = next;
    messageMemory.check(next);
    if (changed) {
      conversationScroll = 0;
      conversationAnchor = null;
      conversationFilter = '';
      friendReturn = null;
      messageNextView = null;
      messageDrafts.clear();
      restoreConversationFocus = false;
      if(dialog.open && currentView) {
        request?.abort();
        // Only carry the current route intent through initial verification, not an account switch.
        const initial=lastVerifiedState==='checking' && next?.state==='signed-in';
        void open(!initial && currentView==='profile' ? 'friends' : currentView, initial ? currentDetail : undefined);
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
  function search(parent, label, value = '') {
    const input = node('input', null, parent, {
      type:'search', placeholder:label, 'aria-label':label, maxlength:'80', autocomplete:'off',
      class:'social-search'
    });
    input.value = value;
    return input;
  }
  const matchesSearch = (term, ...fields) => {
    const query = String(term || '').trim().toLocaleLowerCase().replace(/^@/, '');
    return !query || fields.some(value => String(value || '').toLocaleLowerCase().includes(query));
  };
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
    if (person.relationship === 'friend') {
      const message = button('Message', parent, () => void open('messages', person.id));
      if(options.labelPeer) message.setAttribute('aria-label','Message '+person.display_name);
    }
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
          await open(currentView, currentView==='friends' && panelFor(currentDetail)==='requests' ? {...currentDetail, panel:'requests',peer:undefined} : undefined);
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
      if(options.labelPeer) control.setAttribute('aria-label',labels[action]+' '+person.display_name);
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
  function openFriendPanel(panel, filter) {
    friendReturn = {panel, y:scrollbox.scrollTop, filter:filter?.value || '', generation:accountSnapshot()?.generation};
    history.pushState({...history.state,[friendPanelMarker]:panel},'',hash('friends'));
    void open('friends',{panel, focus:true});
  }
  async function showAddFriend(invite) {
    const viewing = request;
    const socialInvite = typeof invite==='string' ? formatFriendCode(invite) : pendingInvite();
    const codeRead = coverage.friendCode ? query('own-code').catch(() => null) : null;
    const add = node('section', null, content, { class: 'social-card social-add social-add-page' });
    const friendState = node('p', '', add, { class: 'social-copy', role: 'status' });
    const sharePanel = document.createElement('section');
    sharePanel.classList.add('social-share-panel');
    sharePanel.hidden=true;
    if(codeRead) void codeRead.then(code=>{
      if(viewing.signal.aborted || request!==viewing) return;
      const ownerCode = formatFriendCode(code);
      const link = ownerCode ? friendInviteLink(ownerCode) : null;
      if (link) {
        node('h3', 'Share my code', sharePanel, { class:'social-add-heading' });
        const own = node('p', 'Your friend code ', sharePanel, { class: 'social-copy' });
        node('code', ownerCode.match(/.{4}/g).join('-'), own);
        const tools = node('div', null, sharePanel, { class: 'social-friend-tools' });
        const qr = node('section', null, sharePanel, { class: 'social-qr', hidden: '' });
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
        const share = node('input', null, sharePanel, { readonly: '', hidden: '', 'aria-label': 'Your friend invite link' });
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
      sharePanel.hidden = !ownerCode;
    });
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
      if (socialInvite) { lookup.value = socialInvite; form.requestSubmit(); }
    } else {
      node('p', 'Friend lookup is not available in this build.', add);
    }
    // Put the lookup first even if a code resolves before the view has finished painting.
    add.append(sharePanel);
  }
  async function showFriends(detail) {
    const viewing = request;
    const panel = panelFor(detail);
    if(panel==='add')return showAddFriend(detail);
    const people = await query('friends');
    viewing.signal.throwIfAborted();
    const alert = detail?.fromAlert===true ? detail : null;
    const groups = panel==='requests'
      ? [['incoming', 'Incoming requests', 'No incoming requests.'], ['outgoing', 'Sent requests', 'No pending sent requests.']]
      : [['friend', 'Your friends', 'No friends yet.']];
    const restored = !panel && friendReturn?.generation===accountSnapshot()?.generation ? friendReturn : null;
    if(!panel)friendReturn=null;
    let friendFilter, addButton, requestsButton;
    if(!panel){
      const links=node('div',null,content,{class:'social-friend-destinations'});
      if(coverage.friendLookup || coverage.friendCode)
        addButton=button('Add a friend',links,()=>openFriendPanel('add',friendFilter));
      requestsButton=button('Requests',links,()=>openFriendPanel('requests',friendFilter));
      const incoming=(people || []).filter(person=>person.relationship==='incoming').length;
      if(incoming)node('span',String(incoming),requestsButton,{class:'social-count','aria-label':incoming+' incoming requests'});
    }
    for (const [state, heading, empty] of groups) {
      const group = node('section', null, content, { class: 'social-card social-friend-group' });
      const members = (people || []).filter(person => person.relationship === state);
      const groupTitle = node('h3', heading, group, state==='incoming' ? {tabindex:'-1'} : {});
      let focus = groupTitle;
      node('span', String(members.length), groupTitle, { class: 'social-count', 'aria-label': members.length + ' entries' });
      const filter = state==='friend' && members.length ? search(group, 'Search friends') : null;
      if(filter){friendFilter=filter;filter.value=restored?.filter||'';}
      const entries = node('div', null, group);
      const renderFriends = () => {
        entries.replaceChildren();
        const visible = filter ? members.filter(person=>matchesSearch(filter.value,person.display_name,person.handle)) : members;
        list(visible, entries, (person, row) => {
          node('span', initials(person.display_name), row, { class: 'social-avatar social-avatar-small', 'aria-hidden': 'true' });
          const profile = button(person.display_name, row, () => void open('profile', person.id));
          profile.classList.add('social-person');
          if (state==='incoming' && alert?.peer===person.id) focus=profile;
          const actions = node('div', null, row, {class:'social-contact-actions'});
          renderActions(person, actions, { labelPeer: true });
        }, filter?.value.trim() ? 'No matching friends.' : empty);
      };
      filter?.addEventListener('input',renderFriends);
      renderFriends();
      if (state==='incoming' && alert) requestAnimationFrame(()=>{
        if (viewing.signal.aborted || !focus.isConnected || !dialog.open) return;
        focus.focus({preventScroll:true});
        focus.scrollIntoView({block:'nearest',inline:'nearest'});
      });
    }
    if(restored){
      const target=restored.panel==='add' ? addButton : requestsButton;
      requestAnimationFrame(()=>{
        if(viewing.signal.aborted || !dialog.open || !target?.isConnected)return;
        scrollbox.scrollTop=restored.y;
        target.focus({preventScroll:true});
      });
    }
  }
  function markMessagePanel(panel, {replace=false}={}) {
    const next={...history.state,[messagePanelMarker]:panel};
    if(replace)history.replaceState(next,'',hash('messages'));
    else history.pushState(next,'',hash('messages'));
  }
  async function showNewMessage(){
    const started=request;
    const view=node('section',null,content,{class:'social-message-picker','aria-label':'Choose a friend for a new message'});
    node('h3','Choose a friend',view);
    const find=search(view,'Find a friend');
    const results=node('div',null,view);
    node('p','Loading friends…',results,{role:'status'});
    try {
      const people=await query('friends');
      started.signal.throwIfAborted();
      const eligible=(people || []).filter(person=>person.relationship==='friend');
      const render=()=>{
        results.replaceChildren();
        list(eligible.filter(person=>matchesSearch(find.value,person.display_name,person.handle)),results,(person,row)=>{
          const choice=button('',row,()=>{
            markMessagePanel('thread',{replace:true});
            void open('messages',person.id);
          });
          choice.classList.add('social-picker-person');
          node('span',initials(person.display_name),choice,{class:'social-avatar social-avatar-small','aria-hidden':'true'});
          node('span',person.display_name,choice);
        },eligible.length?'No matching friends.':'Add a friend to start a conversation.');
        if(!eligible.length)button('Go to Friends',results,()=>{
          if(history.state?.[messagePanelMarker]){
            messageNextView='friends';
            history.back();
          }else void open('friends');
        });
      };
      find.addEventListener('input',render);
      render();
    }catch(error){
      if(started.signal.aborted)return;
      if(error.status===401||error.status===403)throw error;
      results.replaceChildren();
      node('p','Couldn’t load your friends.',results,{role:'status'});
      button('Try again',results,()=>void open('messages',{picker:true,focus:true}));
    }
  }
  async function showMessages(peer) {
    if(peer?.picker===true)return showNewMessage();
    const started = request;
    const auth = accountSnapshot();
    const validCache = () => {
      const now = accountSnapshot();
      return auth?.state === 'signed-in' && now?.state === 'signed-in' && Number.isSafeInteger(auth.generation) && auth.generation === now.generation;
    };
    if (!peer) {
      const view = node('section', null, content, { class: 'social-card social-conversations', 'aria-label': 'Conversations' });
      const toolbar = node('div',null,view,{class:'social-toolbar'});
      const filter = search(toolbar,'Search conversations',conversationFilter);
      const rows = node('div', null, view);
      let displayed = [];
      const newMessage=button('New message',toolbar,()=>{
        conversationScroll=scrollbox.scrollTop;
        conversationAnchor=null;
        restoreConversationFocus=true;
        markMessagePanel('picker');
        void open('messages',{picker:true,focus:true});
      });
      newMessage.classList.add('social-primary');
      const renderList = data => {
        displayed = data;
        rows.replaceChildren();
        const visible = data.filter(thread=>matchesSearch(filter.value,thread.display_name,thread.body));
        if (!visible.length) {
          const panel = node('section', null, rows, { class:'social-intro', 'data-state':'empty' });
          node('h3', filter.value.trim() ? 'No matching conversations.' : 'No conversations yet.', panel);
          node('p', filter.value.trim() ? 'Try another name or phrase.' : 'Start with someone from your Friends list.', panel, { class:'social-copy' });
          return;
        }
        list(visible, rows, (thread,row) => {
          const count = Number(thread.unread_messages) || 0;
          const openThread = button('', row, () => {
            conversationScroll = scrollbox.scrollTop;
            restoreConversationFocus=true;
            conversationAnchor = { peer:thread.peer, top:openThread.getBoundingClientRect().top-scrollbox.getBoundingClientRect().top };
            markMessagePanel('thread');
            void open('messages',thread.peer);
          });
          openThread.dataset.socialPeer = thread.peer;
          openThread.classList.add('social-conversation-row');
          openThread.dataset.unread=String(count>0);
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
      filter.addEventListener('input',()=>{
        conversationFilter = filter.value;
        conversationAnchor = null;
        conversationScroll = scrollbox.scrollTop = 0;
        renderList(displayed);
      });
      const restoreList = (fallback, anchor) => {
        if(rows.hidden) return;
        const row = anchor && [...rows.querySelectorAll('[data-social-peer]')].find(el => el.dataset.socialPeer===anchor.peer);
        scrollbox.scrollTop = row
          ? scrollbox.scrollTop + row.getBoundingClientRect().top - scrollbox.getBoundingClientRect().top - anchor.top
          : fallback;
        if(restoreConversationFocus && !rows.hidden) {
          restoreConversationFocus = false;
          (row || newMessage).focus({preventScroll:true});
        }
      };
      const cached = messageMemory.list(auth);
      if (cached) { status.textContent = ''; renderList(cached); restoreList(conversationScroll, conversationAnchor); }
      try {
        const list = await query('messages');
        if (validCache()) messageMemory.writeList(auth,list);
        const y = cached ? scrollbox.scrollTop : conversationScroll;
        status.textContent = '';
        if(!cached||JSON.stringify(cached)!==JSON.stringify(list)) {
          // A slower refresh must not yank the list back if the viewer already scrolled.
          const parked = !cached || Math.abs(y-conversationScroll)<=2;
          const focusedPeer=rows.contains(document.activeElement) ? document.activeElement.dataset.socialPeer : null;
          renderList(list);
          restoreList(y, parked ? conversationAnchor : null);
          if(focusedPeer) [...rows.querySelectorAll('[data-social-peer]')].find(el=>el.dataset.socialPeer===focusedPeer)?.focus({preventScroll:true});
        }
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
    let timeline, older, input, send, localStatus, actionSheet, activeMessage, activeTrigger, pressTimer;
    const emojis=[
      ['😀','grin happy'],['😂','laugh tears'],['❤️','red heart love'],['🔥','fire'],['👍','thumbs up yes'],
      ['👎','thumbs down no'],['🎉','celebration party'],['🙏','thanks pray'],['🤔','thinking'],['😮','surprised wow'],
      ['😊','smile'],['💀','skull'],['⚔️','swords combat'],['🛡️','shield protection'],['✨','sparkles magic'],
      ['🎲','dice roll'],['🧙','mage wizard'],['🐉','dragon'],['🌿','leaf nature'],['💧','water blue'],
      ['☀️','sun white'],['🌙','moon night'],['💬','speech chat'],['👋','wave hello'],['🤝','handshake'],
      ['👀','eyes look'],['🙌','hands celebrate'],['😅','sweat smile'],['😢','sad cry'],['🙃','upside down']
    ];
    const cancelHold=()=>{if(pressTimer!==undefined)clearTimeout(pressTimer);pressTimer=undefined;};
    function closeMessageActions(restoreFocus=true){
      cancelHold();
      if(!actionSheet?.open)return;
      const trigger=activeTrigger;
      activeTrigger=null;
      activeMessage=null;
      actionSheet.close();
      actionSheet.replaceChildren();
      if(restoreFocus && trigger?.isConnected)trigger.focus({preventScroll:true});
    }
    function openMessageActions(body,trigger){
      if(started.signal.aborted||actionSheet.open||typeof body!=='string'||!body.trim())return;
      activeMessage=body;
      activeTrigger=trigger;
      actionSheet.replaceChildren();
      const panel=node('div',null,actionSheet,{class:'social-message-actions-panel'});
      node('h3','Message actions',panel,{id:'social-message-actions-title'});
      const fallback=node('div',null,panel,{class:'social-message-copy-fallback',hidden:''});
      const copy=button('Copy text',panel,async()=>{
        const value=activeMessage;
        if(!value)return;
        try{
          if(!navigator.clipboard?.writeText)throw Error('Clipboard unavailable');
          await navigator.clipboard.writeText(value);
          if(started.signal.aborted||activeMessage!==value)return;
          closeMessageActions();
          localStatus.textContent='Message copied.';
        } catch {
          if(started.signal.aborted||activeMessage!==value)return;
          fallback.replaceChildren();
          const selection=field(fallback,'Select text to copy',{readonly:'',rows:3},value,'textarea');
          fallback.hidden=false;
          selection.focus();
          selection.select?.();
        }
      });
      button('Cancel',panel,()=>closeMessageActions());
      actionSheet.showModal();
      copy.focus({preventScroll:true});
    }
    function addPressEvents(body,trigger,value){
      let start=null;
      body.addEventListener('pointerdown',event=>{
        if(event.pointerType!=='touch'&&event.pointerType!=='pen')return;
        cancelHold();
        start={id:event.pointerId,x:event.clientX,y:event.clientY};
        pressTimer=setTimeout(()=>{
          pressTimer=undefined;
          if(start)openMessageActions(value,trigger);
        },500);
      });
      body.addEventListener('pointermove',event=>{
        if(start?.id===event.pointerId && Math.hypot(event.clientX-start.x,event.clientY-start.y)>10){
          start=null;cancelHold();
        }
      });
      for(const type of ['pointerup','pointercancel','pointerleave'])body.addEventListener(type,()=>{
        start=null;cancelHold();
      });
      body.addEventListener('contextmenu',event=>{
        if(!start&&!actionSheet?.open)return;
        event.preventDefault();
        cancelHold();
        if(start){start=null;openMessageActions(value,trigger);}
      });
    }
    const renderThread = ({ stickToBottom=false }={}) => {
      closeMessageActions(false);
      timeline.replaceChildren();
      const pending = box.visible(items);
      const rows = [...items,...pending.map(row=>({...row, optimistic:true}))];
      let previous;
      list(rows,timeline,(item,row)=>{
        row.dataset.sender = item.sender === peer ? 'friend' : 'self';
        const now = new Date(item.sent_at);
        const prior = previous ? new Date(previous.sent_at) : null;
        const dated = Number.isFinite(now.getTime());
        const newDate = dated && (!prior || now.toDateString()!==prior.toDateString());
        const gap = prior ? now-prior : Infinity;
        const grouped = !newDate && gap>=0 && gap<=300000 && previous?.sender===item.sender && !previous?.optimistic && !item.optimistic;
        row.dataset.grouped = String(grouped);
        if(newDate) node('time',now.toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}),row,{class:'social-day',datetime:item.sent_at});
        node('strong', item.sender === peer ? profile.display_name : 'You', row, grouped ? {class:'vh'} : {});
        const time = timeLabel(item.sent_at);
        if (time && !grouped) node('time', time, row, { datetime:item.sent_at });
        const body=node('p', item.body, row,{class:'social-message-body'});
        previous = item;
        if(typeof item.body==='string' && item.body.trim()){
          const trigger=button('⋯',row,()=>openMessageActions(item.body,trigger));
          trigger.classList.add('social-message-action-trigger');
          trigger.setAttribute('aria-label','Message actions');
          trigger.setAttribute('aria-haspopup','dialog');
          addPressEvents(body,trigger,item.body);
        }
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
      const name=profile.display_name || 'Conversation';
      title.textContent=name;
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
      const refreshButton=button('Refresh messages',content,()=>void refresh({stickToBottom:false}).catch(()=>{if(!started.signal.aborted)localStatus.textContent='Couldn’t refresh. Try again.';}));
      refreshButton.classList.add('social-thread-refresh');
      timeline=node('section',null,content,{class:'social-thread','aria-label':'Message history'});
      const form=node('form',null,content,{class:'social-card social-composer'});
      input=field(form,'Message',{maxlength:2000,required:'',rows:2,placeholder:'Message '+name},validCache()?messageDrafts.get(peer):null,'textarea');
      function rememberDraft(){
        if(!validCache()||started.signal.aborted)return;
        messageDrafts.delete(peer);
        if(input.value){messageDrafts.set(peer,input.value.slice(0,2000));}
        if(messageDrafts.size>8)messageDrafts.delete(messageDrafts.keys().next().value);
      }
      input.addEventListener('input',rememberDraft);
      const controls=node('div',null,form,{class:'social-composer-controls'});
      const emojiToggle=button('☺',controls,()=>setEmojiTray(emojiTray.hidden));
      emojiToggle.setAttribute('aria-label','Emoji');
      emojiToggle.setAttribute('aria-expanded','false');
      emojiToggle.setAttribute('aria-controls','social-emoji-tray');
      send=node('button','Send',controls,{type:'submit',class:'btn pri'});
      const emojiTray=node('section',null,form,{id:'social-emoji-tray',class:'social-emoji-tray',hidden:'','aria-labelledby':'social-emoji-title'});
      emojiTray.hidden=true;
      const emojiHeading=node('h3','Emoji',emojiTray,{id:'social-emoji-title',tabindex:'-1'});
      const find=search(emojiTray,'Search emoji');
      const emojiGrid=node('div',null,emojiTray,{class:'social-emoji-grid'});
      const emojiStatus=node('p','',emojiTray,{role:'status',class:'social-emoji-status'});
      let caretStart=0,caretEnd=0;
      function setEmojiTray(visible,{restoreFocus=true}={}){
        emojiTray.hidden=!visible;
        emojiToggle.setAttribute('aria-expanded',String(visible));
        if(visible){
          caretStart=input.selectionStart??input.value.length;
          caretEnd=input.selectionEnd??caretStart;
          find.value='';
          emojiStatus.textContent='';
          renderEmoji();
          emojiHeading.focus({preventScroll:true});
        }else if(restoreFocus)emojiToggle.focus({preventScroll:true});
      }
      function renderEmoji(){
        emojiGrid.replaceChildren();
        const found=emojis.filter(([glyph,name])=>matchesSearch(find.value,name,glyph));
        for(const [glyph,name] of found){
          const pick=button(glyph,emojiGrid,()=>{
            const next=input.value.slice(0,caretStart)+glyph+input.value.slice(caretEnd);
            if(next.length>2000){emojiStatus.textContent='This message is already at the 2,000-character limit.';return;}
            input.value=next;
            rememberDraft();
            setEmojiTray(false,{restoreFocus:false});
            input.focus({preventScroll:true});
            input.setSelectionRange?.(caretStart+glyph.length,caretStart+glyph.length);
          });
          pick.setAttribute('aria-label',name);
          pick.setAttribute('title',name);
        }
        emojiStatus.textContent=found.length?'':'No matching emoji.';
      }
      find.addEventListener('input',renderEmoji);
      find.addEventListener('keydown',event=>{if(event.key==='Enter')event.preventDefault();});
      emojiTray.addEventListener('keydown',event=>{
        if(event.key!=='Escape')return;
        event.preventDefault();
        event.stopPropagation();
        setEmojiTray(false);
      });
      actionSheet=node('dialog',null,content,{class:'social-message-actions','aria-labelledby':'social-message-actions-title'});
      actionSheet.addEventListener('click',event=>{if(event.target===actionSheet)closeMessageActions();});
      actionSheet.addEventListener('cancel',event=>{
        event.preventDefault();event.stopPropagation();closeMessageActions();
      });
      scrollbox.addEventListener('scroll',cancelHold,{signal:started.signal,passive:true});
      started.signal.addEventListener('abort',()=>closeMessageActions(false),{once:true});
      form.addEventListener('submit',event=>{
        event.preventDefault();
        if(working)return;
        if(navigator.onLine===false){localStatus.textContent='Offline. Reconnect to send.';return;}
        const optimistic=box.add(input.value);
        if(!optimistic){localStatus.textContent='Resolve pending messages before adding more.';return;}
        input.value='';
        if(!emojiTray.hidden)setEmojiTray(false,{restoreFocus:false});
        if(validCache())messageDrafts.delete(peer);
        input.focus({preventScroll:true});
        void sendItem(optimistic);
      });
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
          if(validCache())messageDrafts.delete(peer);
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
        messageMemory.drop(auth,peer);if(validCache())messageDrafts.delete(peer);box.clear();content.replaceChildren();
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
      if (!cached || error.status===401||error.status===403||!validCache()){
        messageMemory.drop(auth,peer);box.clear();
        if(validCache()&&(error.status===401||error.status===403))messageDrafts.delete(peer);
        throw error;
      }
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
  async function open(view, detail) {
    if (!views.has(view)) return;
    request?.abort();
    const started = new AbortController();
    request = started;
    if(view==='friends' && detail===undefined && pendingInvite())detail=pendingInvite();
    currentView = view;
    currentDetail = detail;
    if (view === 'friends' && typeof detail==='string' && formatFriendCode(detail)) rememberInvite(detail);
    const friendPanel=view==='friends' ? panelFor(detail) : null;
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
    const messagePanel=view==='messages' ? (detail?.picker===true ? 'picker' : typeof detail==='string' ? 'thread' : null) : null;
    linkedMessageTrail=Boolean(messagePanel && history.state?.[messagePanelMarker]);
    title.textContent = friendPanel==='add' ? 'Add a friend' : friendPanel==='requests' ? 'Requests'
      : messagePanel==='picker' ? 'New message' : messagePanel==='thread' ? 'Conversation' : view==='profile' ? 'Profile' : 'Social';
    exitButton.setAttribute('aria-label',friendPanel ? 'Back to Friends' : messagePanel ? 'Back to Messages' : 'Back to Evercraft');
    const exitText=exitButton.querySelector('span:last-child');
    if(exitText)exitText.textContent = friendPanel ? 'Friends' : messagePanel ? 'Messages' : 'Evercraft';
    dialog.dataset.view = view;
    dialog.dataset.friendPanel = friendPanel || '';
    dialog.dataset.messagePanel = messagePanel || '';
    dialog.dataset.thread = String(messagePanel==='thread');
    nav.hidden = Boolean(friendPanel || messagePanel) || view === 'profile';
    for (const item of nav.querySelectorAll('button')) item.setAttribute('aria-current', String(item.dataset.view === view));
    content.replaceChildren();
    if (!dialog.open) { dialog.showModal(); title.focus({ preventScroll: true }); }
    else if(detail?.focus || messagePanel==='thread')title.focus({preventScroll:true});
    syncViewport();
    scrollbox.scrollTop = 0;
    content.setAttribute('aria-busy', 'true');
    status.textContent = 'Loading ' + views.get(view) + '…';
    try {
      const session=accountSnapshot()?.state==='checking'
        ? await window.EvercraftAccount?.getStatus?.()
        : accountSnapshot();
      started.signal.throwIfAborted();
      if(session?.state==='signed-out')throw Object.assign(Error('No verified account session'),{status:401});
      if(session?.state!=='signed-in')
        throw Object.assign(Error('Account check unavailable'),{status:503,accountCheck:true});
      await ({ profile: showProfile, friends: showFriends, messages: showMessages }[view])(detail);
      if (!started.signal.aborted) {
        if (!status.textContent.startsWith('Offline or unavailable')) status.textContent = '';

      }
    } catch (error) {
      if (started.signal.aborted) return;
      content.replaceChildren();
      if (error.status === 401) {
        status.textContent = failed ? 'Google sign-in didn’t finish. Please try again.' : '';
        const panel = intro(view, 'signed-out', accountSnapshot()?.reason==='expired'
          ? 'Your Evercraft session expired. Sign in to use private Social features. Your decks are still here.'
          : presentation[view].copy+' Sign in to Evercraft to continue.');
        const signIn = button('Sign in to Evercraft', panel, () => {
          // The app owns the real sign-in. This only supplies the current in-app destination.
          const handoff = new CustomEvent('evercraft:app-sign-in-request', {
            cancelable: true, detail: { returnTo: hash(view) },
          });
          if (window.dispatchEvent(handoff)) status.textContent = 'Sign-in is temporarily unavailable. Try again in a moment.';
        });
        signIn.classList.add('social-primary');
      } else {
        status.textContent = '';
        const restricted = error.status === 403;
        const panel = intro(view, restricted ? 'restricted' : 'error', restricted
          ? 'Social access is currently restricted. Your decks are still available.'
          : error.accountCheck ? 'Couldn’t verify your account right now. Your decks are unchanged.'
          : 'Try again when your connection is back. Your decks are unchanged.');
        button(error.accountCheck ? 'Retry account check' : 'Try again', panel, async () => {
          if(error.accountCheck)await window.EvercraftAccount?.getStatus?.({force:true});
          if(request===started && !started.signal.aborted)void open(view, detail);
        });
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
  function exitCurrent(){
    if(currentView==='friends' && panelFor(currentDetail)){
      forgetInvite();
      if(history.state?.[friendPanelMarker])history.back();
      else void open('friends',null);
    }else if(currentView==='messages' && currentDetail){
      if(history.state?.[messagePanelMarker])history.back();
      else {title.focus({preventScroll:true});void open('messages');}
    }else closeSocial();
  }
  exitButton.addEventListener('click',exitCurrent);
  dialog.addEventListener('cancel',event=>{event.preventDefault();exitCurrent();});
  dialog.addEventListener('close', () => {
    request?.abort();
    content.replaceChildren();
    conversationFilter=''; conversationScroll=0; conversationAnchor=null; restoreConversationFocus=false;
    friendReturn=null;
    try { localStorage.removeItem(resumeKey); } catch {}
    forgetInvite();
    const back = priorHash || '#/home';
    const marked = history.state?.[entryMarker];
    const moveBack = !preserveRouteOnClose && marked && lastEntry && location.hash.startsWith('#/account-');
    if (moveBack) {
      // A browser Back also returns to the existing entry, rather than a
      // replacement or another copy of the Home page.
      window.addEventListener('popstate', restoreFocus, {once:true});
      if(history.state?.[friendPanelMarker] || history.state?.[messagePanelMarker])history.go(-2);
      else history.back();
    } else {
      if(!preserveRouteOnClose && location.hash.startsWith('#/account-')){
        const rest={...history.state};delete rest[entryMarker];delete rest[friendPanelMarker];delete rest[messagePanelMarker];history.replaceState(rest,'',safeRoute(back));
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
      let accountSettings=false;
      try {
        const key='evercraft:installed-pilot:v1:account-settings-return';
        const until=Number(sessionStorage.getItem(key));
        sessionStorage.removeItem(key);
        accountSettings=until>Date.now()&&until<=Date.now()+600000&&location.hash==='#/account-profile';
      } catch {}
      location.hash=accountSettings?'#/profile/account':'#/profile';
    } else if (views.has(view)) {
      const recorded = view==='friends' && ['add','requests'].includes(history.state?.[friendPanelMarker]) ? history.state[friendPanelMarker] : null;
      if(!dialog.open||view!==currentView)void open(view,recorded ? {panel:recorded,focus:true} : undefined);
      else if(view==='friends' && !currentDetail?.fromAlert && typeof currentDetail!=='string' && recorded!==panelFor(currentDetail))
        void open(view,recorded ? {panel:recorded,focus:true} : null);
      else if(view==='messages'){
        const marker = history.state?.[messagePanelMarker];
        if(marker==='picker' && currentDetail?.picker!==true)void open(view,{picker:true,focus:true});
        else if(!marker && currentDetail && linkedMessageTrail){
          const back=messageNextView || view;
          messageNextView=null;
          void open(back);
        } else if(marker==='thread' && typeof currentDetail!=='string')history.back();
      }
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
