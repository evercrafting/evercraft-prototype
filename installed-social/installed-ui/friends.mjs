import { mountDmWallpaper } from './dm-wallpaper.mjs?v=dm-wallpaper1';
import { installUsernameSetup, usernameHandle } from './username-setup.mjs?v=username-lowercase1';
import { observeAccountProfile } from './profile-account.mjs?v=profile-confirm2';
import { friendInviteLink, formatFriendCode, parseFriendInvite, scanFriendCamera } from './friend-invite.mjs';
import { conversationPreview, privateThreadMemory, timeLabel } from './message-interaction.mjs';
import { pagesClient } from '../pages-client.mjs?v=social-session-recovery1-messaging2';
import { installedSocialTransport, targetCoverage } from './installed-transport.mjs';
import { mountSharedWallpaper } from './dm-shared-wallpaper.mjs';
import { mountDmMediaPicker } from './dm-media-picker.mjs';
import { boundedPrivateBody, privateDmMediaTransport } from './dm-media-transport.mjs';
import { createActivityFeed } from './realtime-feed.mjs';
import { bindConversationAvatar } from './conversation-avatar.mjs';
import { installedGroupDmReleased, installedDmMediaReleased, installedPeerAvatarReleased, installedSharedWallpaperReleased } from './group-dm-release.mjs?v=messaging1';
(() => {
  const appURL = 'https://evercrafting.github.io/evercraft-prototype/';
  if (location.origin !== 'https://evercrafting.github.io' || location.pathname !== '/evercraft-prototype/') return;
  const broker = pagesClient({browser:window,appURL,brokerURL:'https://evercraft-owner-social.evercraft-app.workers.dev',authorizationURL:'https://evercraft-owner-social.evercraft-app.workers.dev',authorizationPath:'/auth/pages-social',enableGroupDm:installedGroupDmReleased,enableDmMedia:installedDmMediaReleased,enablePeerAvatar:installedPeerAvatarReleased,enableSharedWallpaper:installedSharedWallpaperReleased});
  const {api, coverage} = installedSocialTransport({client:broker,coverage:targetCoverage});
  // One realtime wake-up loop per account, shared by every open chat; runs only while a chat is open and visible.
  let sharedFeed;
  const accountFeed = () => sharedFeed ??= createActivityFeed({request:broker.eventsRequest});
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
      <button type="button" class="social-exit btn" data-social-exit aria-label="Back to Evercraft"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg></button>
      <div class="social-heading"><h2 id="staging-friends-title" tabindex="-1">Social</h2></div>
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
  const usernameSetup=installUsernameSetup({api,snapshot:accountSnapshot,refresh:()=>window.EvercraftAccount?.getStatus({force:true})});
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
      clearOverview();
      if(next?.state==='signed-in') warmOverview();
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
  const overview = new Map();
  function clearOverview() {
    for (const entry of overview.values()) entry.controller.abort();
    overview.clear();
  }
  function readOverview(view) {
    const auth = accountSnapshot();
    if (auth?.state !== 'signed-in' || !Number.isSafeInteger(auth.generation)) return query(view);
    const cached = overview.get(view);
    if (cached?.generation === auth.generation && Date.now() < cached.expires) return cached.promise;
    const controller = new AbortController();
    const entry = {generation:auth.generation, controller, expires:Infinity};
    overview.set(view,entry);
    entry.promise = Promise.resolve()
      .then(() => api('/api/home-screen/social?' + new URLSearchParams({view}),null,controller.signal))
      .then(({data}) => {
        controller.signal.throwIfAborted();
        const current = accountSnapshot();
        if (current?.state !== 'signed-in' || current.generation !== entry.generation)
          throw new DOMException('Account changed','AbortError');
        entry.expires = Date.now() + 10000;
        return data;
      })
      .catch(error => {
        if (overview.get(view) === entry) overview.delete(view);
        throw error;
      });
    return entry.promise;
  }
  function warmOverview() {
    if (accountSnapshot()?.state !== 'signed-in') return;
    for (const view of ['friends','messages']) void readOverview(view).catch(()=>{});
  }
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
    button('Edit Profile',card,()=>{
      closeSocial();
      location.hash='#/profile/edit';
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
        const handle = usernameHandle(value);
        const term = exactCode || (handle && "@"+handle);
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
    const people = await readOverview('friends');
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
  async function showGroups() {
    if(!installedGroupDmReleased||typeof broker.groupAction!=='function')return;
    const started=request;
    const [self,people,pane,transport]=await Promise.all([
      query('profile'),readOverview('friends'),import('./group-dm-pane.mjs?v=groups4'),import('./group-dm-transport.mjs?v=groups4')
    ]);
    started.signal.throwIfAborted();
    if(self?.relationship!=='self'||typeof self.id!=='string'||!Array.isArray(people))throw Object.assign(Error('No verified account'),{status:401});
    const styleId='installed-group-dm-styles';
    if(!document.getElementById(styleId)){
      const link=document.createElement('link');link.id=styleId;link.rel='stylesheet';
      link.href=new URL('installed-social/installed-ui/group-dm-pane.css?v=groups4',appURL).href;
      document.head.append(link);
    }
    const groupRoot=node('section',null,content,{class:'social-group-pane','aria-label':'Group chats'});
    const friendChoices=people.filter(p=>p.relationship==='friend').map(p=>({id:p.id,name:p.display_name}));
    pane.mountGroupDmPane(groupRoot,{
      enabled:true,viewer:self.id,friendChoices,signal:started.signal,feed:accountFeed(),
      api:transport.groupDmTransport({enabled:true,action:broker.groupAction}),
    });
  }
  async function showMessages(peer) {
    if(peer?.groups===true&&installedGroupDmReleased)return showGroups();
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
      if(installedGroupDmReleased)button('Group chats',toolbar,()=>{
        conversationScroll=scrollbox.scrollTop;
        restoreConversationFocus=true;
        markMessagePanel('groups');
        void open('messages',{groups:true,focus:true});
      });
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
        const list = await readOverview('messages');
        started.signal.throwIfAborted();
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
    let profile, items=[], more=false, mounted=false, refreshAfterAck=false, mutationVersion=0;
    let fitInputNow=()=>{};
    let again=false, refreshSeq=0, appliedSeq=0, ackRefresh=false, ackAgain=false;
    let timeline, older, input, send, localStatus, latest, refreshTimer;
    let checking=false, paging=false, refreshFailures=0, unseen=0, jumpFrame=0, composerFrame=0;
    const media=privateDmMediaTransport({enabled:installedDmMediaReleased,request:broker.mediaRequest});
    let picker, avatar;
    const attachmentUrls=new Set();
    const clearAttachment=url=>{if(attachmentUrls.delete(url))URL.revokeObjectURL(url);};
    started.signal.addEventListener('abort',()=>attachmentUrls.forEach(clearAttachment),{once:true});
    const privateAvatar=async (asset,rendition,{signal})=>{
      const response=await broker.avatarRequest(peer,asset,rendition,{signal});
      if(!response.ok||!response.headers.get('Cache-Control')?.includes('no-store'))return null;
      const type=response.headers.get('Content-Type');
      if(!asset&&type!=='application/json')return null;
      if(asset&&!['image/jpeg','image/png','image/webp','image/gif'].includes(type))return null;
      const chunks=await boundedPrivateBody(response,asset?(rendition==='still'?128:512)*1024:2048,signal);
      const blob=new Blob(chunks,{type});
      return asset?blob:JSON.parse(await blob.text());
    };
    const peerSlot=(parent,name,className)=>node('span',initials(name),parent,{
      class:className,'aria-hidden':'true',...(installedPeerAvatarReleased&&{'data-peer-avatar':initials(name)}),
    });
    // Private media in a bubble. The box is reserved from the message's own type/size metadata before any bytes
    // arrive, so nothing shifts: local preview for what I just sent, otherwise the small private preview, then
    // the full image or GIF swapped into the same box. Every fetch goes through the authorized broker (no-store).
    const localPreviews=new Map(), mediaCache=new Map();
    const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
    const holdUrl=blob=>{const url=URL.createObjectURL(blob);attachmentUrls.add(url);return url;};
    const dropMedia=key=>{
      const local=localPreviews.get(key);if(local?.url)clearAttachment(local.url);localPreviews.delete(key);
      const cache=mediaCache.get(key);if(cache){cache.abort.abort();clearAttachment(cache.thumb);clearAttachment(cache.full);mediaCache.delete(key);}
    };
    const localPreview=row=>{
      let local=localPreviews.get(row.key);
      if(!local){
        const draft=row.media.draft;
        local={url:draft.type==='image/gif'&&reduced()?null:holdUrl(draft.file),type:draft.type,width:row.media.width,height:row.media.height};
        localPreviews.set(row.key,local);
      }
      return local;
    };
    const frame=(parent,width,height,type)=>{
      const wrap=node('div',null,parent,{class:'social-dm-media'});
      if(Number.isInteger(width)&&Number.isInteger(height)&&width>0&&height>0)wrap.style.aspectRatio=width+' / '+height;
      else wrap.dataset.unsized='true';
      if(type==='image/gif')wrap.dataset.kind='gif';
      return wrap;
    };
    const show=(wrap,url,state)=>{
      let img=wrap.querySelector('img');
      if(!img)img=node('img',null,wrap,{alt:'Message attachment',class:'social-dm-image',decoding:'async'});
      img.src=url;wrap.dataset.state=state;
    };
    function mountLocalMedia(bubble,row){
      const local=localPreview(row);
      const wrap=frame(bubble,local.width,local.height,local.type);
      if(local.url)show(wrap,local.url,row.state==='sent'?'ready':'uploading');
      else{wrap.dataset.state=row.state==='sent'?'ready':'uploading';wrap.dataset.still='true';node('span','GIF',wrap,{class:'social-dm-media-label'});}
    }
    function mountMedia(bubble,item,friend,record,key){
      const local=localPreviews.get(key);
      const wrap=frame(bubble,item.media_width??local?.width,item.media_height??local?.height,item.media_type??local?.type);
      let cache=mediaCache.get(key);
      if(local){ // my own just-sent media: already on this phone, nothing to download
        if(local.url)show(wrap,local.url,'ready');else{wrap.dataset.state='ready';wrap.dataset.still='true';node('span','GIF',wrap,{class:'social-dm-media-label'});}
      }else{
        if(!cache){cache={abort:new AbortController(),thumb:null,full:null,failed:false,started:false};mediaCache.set(key,cache);}
        if(cache.full)show(wrap,cache.full,'ready');
        else if(cache.thumb)show(wrap,cache.thumb,'preview');
        else wrap.dataset.state='loading';
        if(!cache.started){
          cache.started=true;
          const stop=()=>started.signal.aborted||cache.abort.signal.aborted;
          const paint=(url,state)=>{const live=bubbleNodes.get(record.key)?.row?.querySelector('.social-dm-media');if(live)show(live,url,state);};
          (async()=>{
            try{
              // The full image starts downloading at once, next to the small preview (not after it), so it lands one
              // round trip sooner. The preview is best effort: it paints only while the full image isn't there yet,
              // and a missing preview never hides the photo. Only the full image's answer decides "unavailable".
              const full=media.read(item.id,{signal:cache.abort.signal,reducedMotion:reduced()});
              media.readThumb(item.id,{signal:cache.abort.signal}).then(thumb=>{
                if(stop()||cache.full||cache.failed)return;
                cache.thumb=holdUrl(thumb);paint(cache.thumb,'preview');
              },()=>{/* no preview: the full image decides */});
              const result=await full;
              if(stop())return;
              if(!result.blob){const live=bubbleNodes.get(record.key)?.row?.querySelector('.social-dm-media');if(live){live.dataset.state=cache.thumb?'preview':'ready';live.dataset.still='true';}return;}
              cache.full=holdUrl(result.blob);paint(cache.full,'ready');
            }catch(error){
              if(stop())return;
              cache.failed=true;cache.started=false;
              const live=bubbleNodes.get(record.key)?.row?.querySelector('.social-dm-media');
              if(live){
                if(error.status===404||error.status===403){live.dataset.state='gone';live.replaceChildren();node('span','This attachment is unavailable.',live,{class:'social-dm-media-label'});}
                else{live.dataset.state='failed';const again=button('Couldn’t load. Tap to retry',live,()=>{cache.failed=false;again.remove();mountMedia(bubble,item,friend,record,key);});}
              }
            }
          })();
        }
      }
      if(!friend)button('Delete attachment',bubble,async()=>{
        try{
          await media.revoke(item.id,{signal:started.signal});
          if(started.signal.aborted)return;
          dropMedia(key);
          wrap.remove();
          await refresh();
        }catch{if(!started.signal.aborted)localStatus.textContent='Couldn’t delete the attachment. Try again.';}
      });
    }
    const readIds=new Set();
    const atLatest=()=>scrollbox.scrollHeight-scrollbox.clientHeight-scrollbox.scrollTop<=36;
    const dismissLatest=()=>{
      unseen=0;
      if(latest)latest.hidden=true;
    };
    const markVisibleRead=()=>{
      if(!validCache()||!atLatest()||document.hidden)return;
      const unread=items.filter(item=>item.sender===peer&&!item.read_at&&!readIds.has(item.id)).map(item=>item.id);
      if(!unread.length)return;
      if(readIds.size>=500)readIds.clear();
      unread.forEach(id=>readIds.add(id));
      void api('/api/home-screen/social?view=thread',{operation:'read',peer,ids:unread},started.signal)
        .catch(()=>unread.forEach(id=>readIds.delete(id)));
    };
    const receive=async()=>{
      if(started.signal.aborted||document.hidden||navigator.onLine===false||!validCache()||paging)return;
      if(checking){again=true;return;} // a wake-up during a fetch triggers exactly one more fetch
      checking=true;
      try{
        await refresh({incoming:true});
        refreshFailures=0;
      }catch(error){
        if(started.signal.aborted)return;
        if(error.status===401||error.status===403){
          avatar?.clear();
          messageMemory.drop(auth,peer); messageDrafts.delete(peer); box.clear();
          content.replaceChildren();
          void open('messages',peer);
        } else refreshFailures++;
      }finally{checking=false;if(again&&!started.signal.aborted){again=false;void receive();}}
    };
    // The realtime wake-up is the fast path; the timer stays as the safety net (slower while the feed is healthy).
    const feed=media||installedGroupDmReleased?accountFeed():null;
    const scheduleRefresh=()=>{
      clearTimeout(refreshTimer);
      if(document.hidden||started.signal.aborted)return;
      refreshTimer=setTimeout(async()=>{
        await receive();
        scheduleRefresh();
      },feed?.connected?20000:Math.min(25000,4000*2**Math.min(refreshFailures,3)));
    };
    started.signal.addEventListener('abort',()=>{
      clearTimeout(refreshTimer);cancelAnimationFrame(jumpFrame);cancelAnimationFrame(composerFrame);
    },{once:true});
    const selfAvatar=(parent,variant)=>{
      const avatar=node('span',null,parent,{class:'social-self-avatar '+variant,'aria-hidden':'true'});
      let image=null;
      try{image=window.EvercraftLocalChatAvatar?.();}catch{}
      if(image instanceof Element){avatar.append(image);}
      else avatar.textContent=initials(auth?.name||'You');
      return avatar;
    };
    const bubbleNodes=new Map(), sentKeys=new Map();
    let threadRows, emptyThread;
    const renderThread = ({ stickToBottom=false,animateNew=false }={}) => {
      if(!threadRows){
        emptyThread=node('p','Start the conversation.',timeline,{class:'social-thread-empty'});
        threadRows=node('ul',null,timeline);
      }
      const pending=box.visible(items);
      const rows=[...items,...pending.map(row=>({...row,optimistic:true}))];
      const active=new Set();
      emptyThread.hidden=rows.length>0;
      let previous, cursor=threadRows.firstChild;
      for(const [index,item] of rows.entries()){
        const friend=item.sender===peer;
        const timestamp=new Date(item.sent_at), prior=previous&&new Date(previous.sent_at);
        const date=Number.isFinite(+timestamp)&&(!prior||timestamp.toDateString()!==prior.toDateString());
        const gap=prior?+timestamp-Number(prior):Infinity;
        const grouped=!date&&gap>=0&&gap<=300000&&previous?.sender===item.sender&&!previous?.optimistic&&!item.optimistic;
        const sendKey=!friend&&(item.key||item.client_id||sentKeys.get(item.id));
        const key=sendKey?'out:'+sendKey:'server:'+(item.id||index);
        const stamp=JSON.stringify([friend,date,grouped,item.body,item.sent_at,item.state,item.optimistic,item.has_attachment,item.media_width,item.media_height,profile.display_name]);
        let record=bubbleNodes.get(key);
        if(!record||record.stamp!==stamp){
          const row=record?.row||document.createElement('li');
          row.dataset.sender=friend?'friend':'self';
          row.dataset.grouped=String(grouped);
          if(item.id)row.dataset.messageId=item.id;
          row.querySelector(':scope > .social-day')?.remove();
          if(date){
            const day=node('time',timestamp.toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}),row,{class:'social-day',datetime:item.sent_at});
            row.prepend(day);
          }
          // A server acknowledgement updates the contents of the same animated
          // line rather than replacing it halfway through its entrance.
          const line=record?.line||node('div',null,row,{class:'social-message-line'});
          line.replaceChildren();
          if(animateNew&&!record&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
            row.dataset.entering='true';
            line.addEventListener('animationend',()=>{delete row.dataset.entering;},{once:true});
          }

          if(friend)peerSlot(line,profile.display_name,'social-bubble-avatar');
          const stack=node('div',null,line,{class:'social-message-stack'});
          const meta=node('div',null,stack,{class:grouped?'vh':'social-bubble-meta'});
          node('strong',friend?profile.display_name:'You',meta,{class:friend?'':'vh'});
          const time=timeLabel(item.sent_at);
          if(time&&!grouped)node('time',time,meta,{datetime:item.sent_at});
          const bubble=node('div',null,stack,{class:'social-message-bubble'});
          if(item.kind==='media'&&item.media)mountLocalMedia(bubble,item);
          if(item.body||item.kind!=='media')node('p',item.body,bubble);
          if(item.optimistic){
            row.dataset.state=item.state;
            node('small',item.state==='pending'?'Sending…':item.state==='sent'?'Sent':'Not sent',bubble,
              {class:item.state==='error'?'social-delivery':'vh',role:'status'});
            if(item.state==='error')button('Retry',bubble,()=>{
              const original=box.find(item.key);
              if(original&&box.pending(original)){renderThread();void pump(original.kind);}
            });
          }else delete row.dataset.state;
          if(!friend)selfAvatar(line,'social-self-bubble');
          record={row,line,stamp,key};
          if(!item.optimistic&&item.has_attachment===false&&!friend)dropMedia(sendKey||key);
          if(media&&!item.optimistic&&item.has_attachment===true)mountMedia(bubble,item,friend,record,sendKey||item.id);
          bubbleNodes.set(key,record);
        }
        active.add(key);
        if(record.row!==cursor)threadRows.insertBefore(record.row,cursor);
        cursor=record.row.nextSibling;
        previous=item;
      }
      for(const [key,record] of bubbleNodes)if(!active.has(key)){
        clearAttachment(record.url);
        record.row.remove();
        bubbleNodes.delete(key);
      }
      // Media for rows that left the thread (deleted, access revoked, thread reloaded) is released at once.
      const live=new Set(rows.filter(row=>row.optimistic?row.kind==='media':row.has_attachment===true).map(row=>(row.sender===peer?null:(row.key||row.client_id||sentKeys.get(row.id)))||row.id));
      for(const key of [...mediaCache.keys(),...localPreviews.keys()])if(!live.has(key))dropMedia(key);
      if(stickToBottom){scrollbox.scrollTop=scrollbox.scrollHeight;dismissLatest();}
    };
    async function mountBackground(){
      try{
        const owner=await query('profile');
        if(started.signal.aborted||!validCache()||owner?.relationship!=='self')return;
        const skin=mountDmWallpaper(scrollbox,{ownerId:owner.id,peerId:peer,signal:started.signal});
        const hasWall=await skin.ready;
        if(started.signal.aborted||!validCache())return;
        const head=title.closest('.social-header-inner');
        const settings=node('details',null,head,{class:'social-wallpaper-settings'});
        const toggle=node('summary',null,settings,{'aria-label':'Chat background',title:'Chat background'});
        node('span',null,toggle,{'aria-hidden':'true'});
        // A landscape icon identifies the photo control independently of the text label.
        toggle.firstElementChild.innerHTML='<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="9" r="1.3"/><path d="m4 17 4-4 3 3 4-5 5 6"/></svg>';
        const panel=node('section',null,settings,{class:'social-wallpaper-menu','aria-label':'Chat background options'});
        node('strong','Chat background',panel);
        node('p','Only you can see this photo, on this device.',panel);
        const input=node('input',null,panel,{type:'file',accept:'image/jpeg,image/png,image/webp,image/gif',hidden:''});
        const pick=button('Choose photo',panel,()=>input.click());
        const status=node('p','',panel,{role:'status'});
        const remove=button('Remove background',panel,()=>void update(()=>skin.clear()));
        remove.disabled=!hasWall;
        async function update(save){
          pick.disabled=remove.disabled=true;
          status.textContent='Updating background…';
          try{
            const selected=await save();
            if(started.signal.aborted)return;
            remove.disabled=!selected;
            status.textContent=selected?'Background saved on this device.':'Background removed.';
            settings.open=false;
            toggle.focus({preventScroll:true});
          }catch(error){
            if(started.signal.aborted)return;
            remove.disabled=!scrollbox.style.getPropertyValue('--dm-wallpaper');
            status.textContent=error instanceof TypeError?error.message:'Couldn’t change the background.';
          }finally{if(!started.signal.aborted)pick.disabled=false;}
        }
        input.addEventListener('change',()=>{
          const photo=input.files?.[0];
          input.value='';
          if(photo)void update(()=>skin.choose(photo));
        },{signal:started.signal});
        if(broker.wallpaperRequest)mountSharedWallpaper({menu:panel,canvas:scrollbox,peer,request:broker.wallpaperRequest,signal:started.signal,enabled:true});
        started.signal.addEventListener('abort',()=>settings.remove(),{once:true});
      }catch{
        // A missing session, IndexedDB, or image codec must not stop text chat.
      }
    }
    const mount = () => {
      if (mounted) return;
      mounted = true;
      const name=profile.display_name || 'Conversation';
      title.replaceChildren();
      peerSlot(title,name,'social-header-avatar');
      if(broker.avatarRequest)avatar=bindConversationAvatar({
        root:dialog,peer,enabled:true,signal:started.signal,
        getGrant:(_peer,options)=>privateAvatar(undefined,undefined,options),
        fetchPhoto:(_peer,asset,options)=>privateAvatar(asset,'original',options),
        fetchUploaded:(_peer,asset,options)=>privateAvatar(asset,options.still?'still':'original',options),
      });
      node('span',name,title,{class:'social-thread-name'});
      void mountBackground();
      localStatus = node('p', '', content, { role:'status',class:'social-thread-status' });
      older = button('Older messages', content, async () => {
        const first=items[0];
        if (!first||!more||paging) return;
        paging=true;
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
        finally { paging=false; older.disabled=false; }
      });
      const refreshButton=button('Refresh messages',content,()=>void receive());
      refreshButton.classList.add('social-quiet-action');
      refreshButton.classList.add('social-thread-refresh');
      timeline=node('section',null,content,{class:'social-thread',tabindex:'-1','aria-label':'Message history'});
      const form=node('form',null,content,{class:'social-card social-composer'});
      latest=button('New messages ↓',form,()=>{
        dismissLatest();timeline.focus({preventScroll:true});
        cancelAnimationFrame(jumpFrame);
        const from=scrollbox.scrollTop;
        if(matchMedia('(prefers-reduced-motion: reduce)').matches)scrollbox.scrollTop=scrollbox.scrollHeight;
        else{
          const t0=performance.now();
          const move=timestamp=>{
            if(started.signal.aborted)return;
            const t=Math.min(1,(timestamp-t0)/190);
            const bottom=scrollbox.scrollHeight-scrollbox.clientHeight;
            scrollbox.scrollTop=from+(bottom-from)*(1-(1-t)**3);
            if(t<1)jumpFrame=requestAnimationFrame(move);
          };
          jumpFrame=requestAnimationFrame(move);
        }
      });
      latest.classList.add('social-latest');
      latest.hidden=true;
      selfAvatar(form,'social-self-composer');
      input=node('textarea',null,form,{'aria-label':'Message',maxlength:2000,required:'',rows:1,placeholder:'Message '+name,autocapitalize:'sentences'});
      if(media)picker=mountDmMediaPicker(form,{allow:true,signal:started.signal,onChange:draft=>{
        input.required=!draft;syncSend();
      }});
      input.value=validCache()?messageDrafts.get(peer)||'':'';
      send=node('button',null,form,{type:'submit',class:'btn pri social-send-icon','aria-label':'Send'});
      send.innerHTML='<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M3.7 4.2a.7.7 0 0 1 .95-.69l16.56 7.85a.7.7 0 0 1 0 1.28L4.65 20.49a.7.7 0 0 1-.95-.69l.78-6.27L13.2 12l-8.72-1.53-.78-6.27Z"/></svg>';
      syncSend();
      const fitInput=()=>{
        if(composerFrame)return;
        composerFrame=requestAnimationFrame(()=>{
          composerFrame=0;
          if(started.signal.aborted)return;
          const pinned=atLatest(), prior=input.style.height;
          input.style.height='auto';
          const height=Math.max(44,Math.min(input.scrollHeight,112))+'px';
          input.style.height=height;
          if(pinned&&prior!==height)scrollbox.scrollTop=scrollbox.scrollHeight;
        });
      };
      fitInput();
      fitInputNow=fitInput;
      scrollbox.addEventListener('scroll',()=>{
        if(atLatest()){dismissLatest();markVisibleRead();}
      },{passive:true,signal:started.signal});
      document.addEventListener('visibilitychange',()=>{
        if(document.hidden)clearTimeout(refreshTimer);
        else {void receive();scheduleRefresh();void avatar?.refresh();}
      },{signal:started.signal});
      input.addEventListener('input',()=>{
        fitInput();
        syncSend();
        if(!validCache()||started.signal.aborted)return;
        messageDrafts.delete(peer);
        if(input.value){messageDrafts.set(peer,input.value.slice(0,2000));}
        if(messageDrafts.size>8)messageDrafts.delete(messageDrafts.keys().next().value);
      });
      form.addEventListener('submit',event=>{
        event.preventDefault();
        // The composer is never blocked: every tap queues a row with its own idempotency key and returns at once.
        const draft=picker?.current();
        if(!draft&&!input.value.trim())return;
        if(draft){queueAttachment(draft);return;}
        const optimistic=box.add(input.value);
        if(!optimistic){localStatus.textContent='Several messages are still sending. Wait a moment, or retry the one that failed.';return;}
        input.value='';
        fitInput();
        if(validCache())messageDrafts.delete(peer);
        input.focus({preventScroll:true});
        if(navigator.onLine===false)localStatus.textContent='Offline. Messages will send when you reconnect.';
        renderThread({stickToBottom:true,animateNew:true});
        void pump('text');
      });
      window.addEventListener('offline',()=>{localStatus.textContent=box.size?'Offline. Messages will send when you reconnect.':'Offline. Reconnect to send or refresh.';},{signal:started.signal});
      window.addEventListener('online',()=>{
        localStatus.textContent='Connection restored. Refreshing…';
        void pump('text');void pump('media');
        void receive().then(()=>{if(!started.signal.aborted)localStatus.textContent='';});
        scheduleRefresh();
      },{signal:started.signal});
    };
    function syncSend(){
      if(send)send.disabled=(!input.value.trim()&&!picker?.current());
    }
    function queueAttachment(draft){
      const row=box.addMedia(draft,input.value);
      if(!row){localStatus.textContent='Several messages are still sending. Wait a moment, or retry the one that failed.';return;}
      localPreview(row); // the sender's own copy shows at once; nothing is downloaded for it
      picker.clear();
      input.value='';messageDrafts.delete(peer);
      input.required=true;syncSend();fitInputNow();
      input.focus({preventScroll:true});
      if(navigator.onLine===false)localStatus.textContent='Offline. Messages will send when you reconnect.';
      renderThread({stickToBottom:true,animateNew:true});
      void pump('media');
    }
    async function refresh({stickToBottom=false,incoming=false}={}){
      const beforeWrite=mutationVersion, seq=++refreshSeq;
      const thread=await threadApi();
      started.signal.throwIfAborted();
      // A newer fetch already landed, or a send finished while this one was in flight (its snapshot may predate it).
      if(seq<appliedSeq||(incoming&&(paging||beforeWrite!==mutationVersion||!validCache())))return;
      appliedSeq=seq;
      const knownFirst=items.findIndex(item=>item.id===thread.items[0]?.id);
      const next=knownFirst>0?[...items.slice(0,knownFirst),...thread.items]:thread.items;
      if(knownFirst<=0)more=thread.more;
      if (validCache()) messageMemory.put(auth,peer,{profile,thread});
      older.hidden=!more;
      const follow=stickToBottom||atLatest();
      const oldY=scrollbox.scrollTop;
      const viewportTop=scrollbox.getBoundingClientRect().top;
      const anchor=!follow&&[...timeline.querySelectorAll('[data-message-id]')]
        .find(row=>row.getBoundingClientRect().bottom>viewportTop);
      const top=anchor&&anchor.getBoundingClientRect().top;
      const previous=new Set(items.map(row=>row.id));
      const additions=incoming?next.filter(row=>row.sender===peer&&!previous.has(row.id)).length:0;
      const changed=JSON.stringify(next)!==JSON.stringify(items);
      items=next;
      if(!incoming||changed) {
        renderThread({stickToBottom:follow,animateNew:incoming&&follow});
        if(!follow){
          const same=anchor&&[...timeline.querySelectorAll('[data-message-id]')]
            .find(row=>row.dataset.messageId===anchor.dataset.messageId);
          scrollbox.scrollTop=same?scrollbox.scrollTop+same.getBoundingClientRect().top-top:oldY;
          if(additions){unseen+=additions;latest.textContent=unseen+(unseen===1?' new message ↓':' new messages ↓');latest.hidden=false;}
        }
      }
      markVisibleRead();
    }
    // Delivery. Two lanes (text, media), each strictly in order, running side by side: a long upload never holds back
    // text. A row stays "Sending" (quiet) through dropped connections and retries with the SAME idempotency key, so
    // the server returns the original message instead of a duplicate; only a real failure shows Retry.
    const pumps={text:false,media:false};
    const untilOnline=()=>new Promise(resolve=>{
      const done=()=>{window.removeEventListener('online',done);clearTimeout(timer);resolve();};
      const timer=setTimeout(done,5000);window.addEventListener('online',done);
    });
    const pause=ms=>new Promise(resolve=>{const timer=setTimeout(resolve,ms);started.signal.addEventListener('abort',()=>{clearTimeout(timer);resolve();},{once:true});});
    async function pump(kind){
      if(pumps[kind])return;
      pumps[kind]=true;
      try{
        for(;;){
          if(started.signal.aborted)return;
          const row=box.next(kind);
          if(!row)return;
          if(!(await deliver(row)))return;
        }
      }finally{pumps[kind]=false;}
    }
    async function deliver(row){
      row.inflight=true;mutationVersion++;
      try{
        for(;;){
          if(started.signal.aborted)return false;
          if(navigator.onLine===false){await untilOnline();continue;}
          try{
            let serverId;
            if(row.kind==='media')serverId=await media.send(peer,row.media.draft,row.body,{signal:started.signal});
            else{
              const result=await api('/api/home-screen/social?view=thread',{operation:'send',peer,body:row.body,id:row.key},started.signal);
              serverId=result.data;
            }
            if(started.signal.aborted)return false;
            if(typeof serverId==='string'){
              sentKeys.set(serverId,row.key);
              if(sentKeys.size>40)sentKeys.delete(sentKeys.keys().next().value);
            }
            box.complete(row,serverId);mutationVersion++;
            overview.get('messages')?.controller.abort();
            overview.delete('messages');
            void readOverview('messages').catch(()=>{});
            renderThread({stickToBottom:true});
            void afterAck();
            return true;
          }catch(error){
            if(started.signal.aborted)return false;
            if(error.status===401||(error.status===403&&row.kind!=='media')){
              messageMemory.clear();
              if(validCache())messageDrafts.delete(peer);
              box.failed(row);box.clear();items=[];
              void open('messages',peer);
              return false;
            }
            const transient=error.status===undefined||[429,502,503,504].includes(error.status)||error.name==='TypeError';
            if(transient&&++row.attempts<=6){
              await pause(error.status===429?15000:Math.min(15000,1000*2**(row.attempts-1)));
              continue;
            }
            box.failed(row);
            localStatus.textContent=row.kind==='media'&&error.message&&error.status!==undefined&&error.status!==503?error.message:'Couldn’t confirm delivery. Retry sends the same message once.';
            renderThread({stickToBottom:true});
            return false;
          }
        }
      }finally{row.inflight=false;}
    }
    async function afterAck(){
      if(ackRefresh){ackAgain=true;return;}
      ackRefresh=true;
      try{
        do{ackAgain=false;
          try{await refresh({stickToBottom:true});refreshAfterAck=false;localStatus.textContent=localStatus.textContent==='Sent. Refresh to update the thread.'?'':localStatus.textContent;}
          catch{refreshAfterAck=true;if(!started.signal.aborted)localStatus.textContent='Sent. Refresh to update the thread.';}
        }while(ackAgain&&!started.signal.aborted);
      }finally{ackRefresh=false;}
    }
    // Once the thread is on screen: wake on server changes, and resume anything left unsent (same keys, no duplicates).
    let live=false;
    function goLive(){
      if(live||started.signal.aborted)return;
      live=true;
      if(feed)started.signal.addEventListener('abort',feed.subscribe(()=>void receive()),{once:true});
      void pump('text');void pump('media');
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
      if (mutationVersion===0) { items=thread.items;more=thread.more; }
      mount();
      if(validCache()&&mutationVersion===0)messageMemory.put(auth,peer,{profile,thread});
      older.hidden=!more;
      renderThread({stickToBottom:!cached||refreshAfterAck});
      markVisibleRead();
      void avatar?.refresh();
      scheduleRefresh();
      goLive();
    } catch(error) {
      avatar?.clear();
      if (!cached || error.status===401||error.status===403||!validCache()){
        messageMemory.drop(auth,peer);box.clear();
        if(validCache()&&(error.status===401||error.status===403))messageDrafts.delete(peer);
        throw error;
      }
      localStatus.textContent='Offline or unavailable. Showing recent messages.';
      scheduleRefresh();
      goLive();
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
  window.addEventListener('evercraft:username-created',()=>{
    if(dialog.open&&currentView)void open(currentView,currentDetail);
    else followBrowserRoute();
  });
  window.addEventListener('focus',()=>void refreshActivity());
  window.addEventListener('pageshow',()=>{ if(currentSession()!==null)void refreshActivity(); });
  window.addEventListener('load',()=>{ if(currentSession()!==null) { void refreshActivity(); warmOverview(); } },{once:true});
  window.addEventListener('evercraft:social-action-saved',()=>{ clearOverview(); if(currentSession()!==null)void refreshActivity(true); });
  async function open(view, detail) {
    if (!views.has(view)) return;
    if(usernameSetup.required()){usernameSetup.show();return;}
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
    const messagePanel=view==='messages' ? (detail?.picker===true ? 'picker' : detail?.groups===true&&installedGroupDmReleased ? 'groups' : typeof detail==='string' ? 'thread' : null) : null;
    linkedMessageTrail=Boolean(messagePanel && history.state?.[messagePanelMarker]);
    title.textContent = friendPanel==='add' ? 'Add a friend' : friendPanel==='requests' ? 'Requests'
      : messagePanel==='picker' ? 'New message' : messagePanel==='groups' ? 'Group chats' : messagePanel==='thread' ? 'Conversation' : view==='profile' ? 'Profile' : 'Social';
    exitButton.setAttribute('aria-label',friendPanel ? 'Back to Friends' : messagePanel ? 'Back to Messages' : 'Back to Evercraft');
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
    status.textContent = detail || view === 'profile' ? 'Loading ' + views.get(view) + '…' : '';
    try {
      const current=accountSnapshot();
      const session=current?.state==='signed-in' ? current :
        (await window.EvercraftAccount?.getStatus?.({force:current?.state!=='checking'}))??current;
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
      if (error.status === 401 && accountSnapshot()?.state === 'signed-out') {
        location.hash = '#/signin?next=' + view;
        closeSocial();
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
  let edgeTouch=null;
  dialog.addEventListener('touchstart',event=>{
    const touch=event.touches[0];
    edgeTouch=event.touches.length===1&&touch.clientX<=24&&
      !event.target.closest('input,textarea,[contenteditable],button,a,select')?
      {id:touch.identifier,x:touch.clientX,y:touch.clientY}:null;
  },{passive:true});
  dialog.addEventListener('touchcancel',()=>{edgeTouch=null},{passive:true});
  dialog.addEventListener('touchend',event=>{
    const start=edgeTouch;
    edgeTouch=null;
    if(!start||event.touches.length||!dialog.open)return;
    const touch=Array.from(event.changedTouches).find(touch=>touch.identifier===start.id);
    if(!touch)return;
    const dx=touch.clientX-start.x,dy=touch.clientY-start.y;
    if(dx<72||Math.abs(dy)>dx*.45)return;
    if(event.cancelable)event.preventDefault();
    exitCurrent();
  },{passive:false});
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
      location.hash=accountSettings?'#/profile/edit':'#/profile';
    } else if (views.has(view)) {
      const recorded = view==='friends' && ['add','requests'].includes(history.state?.[friendPanelMarker]) ? history.state[friendPanelMarker] : null;
      if(!dialog.open||view!==currentView)void open(view,recorded ? {panel:recorded,focus:true} : undefined);
      else if(view==='friends' && !currentDetail?.fromAlert && typeof currentDetail!=='string' && recorded!==panelFor(currentDetail))
        void open(view,recorded ? {panel:recorded,focus:true} : null);
      else if(view==='messages'){
        const marker = history.state?.[messagePanelMarker];
        if(marker==='picker' && currentDetail?.picker!==true)void open(view,{picker:true,focus:true});
        else if(marker==='groups' && installedGroupDmReleased && currentDetail?.groups!==true)void open(view,{groups:true,focus:true});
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
