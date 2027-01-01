import {bindSocialSearchClear} from './search-clear.mjs';
import {privateVoiceTransport} from './voice-transport.mjs';
import {mountVoiceConversation} from './voice-conversation.mjs';
import {privateGroupMediaTransport} from './group-media-transport.mjs';
import {mountGroupDmPane} from './group-hub.mjs?v=group-media-voice1';
import {groupDmTransport} from './group-dm-transport.mjs?v=groups6-media1';
import {watchInbox} from './inbox-refresh.mjs';
import {mountPresenceLifecycle} from './presence-lifecycle.mjs?v=presence-checked1';
import {mountPeerPresence, mountOwnPresence} from './presence-controls.mjs?v=presence-checked1-status-polish1-header-presence1';
import {alertSettings} from './chat-local.mjs';
import {chatKey,chatTools,plainBody,waitForRetry} from './hub-tools.mjs';
import { mountDmWallpaper } from './dm-wallpaper-messaging.mjs';
import { installUsernameSetup, usernameHandle } from './username-setup.mjs?v=username-lowercase1-synconboarding1';
import { observeAccountProfile, commitVerifiedSocialProfile } from './profile-account-avatar.mjs?v=profile-polish1-save-draft1-photo-editor2-privacy-rows1-syncwriter1-synconboarding1';
import { friendInviteLink, formatFriendCode, parseFriendInvite, scanFriendCamera } from './friend-invite.mjs';
import { conversationPreview, privateThreadMemory, timeLabel } from './message-interaction-messaging.mjs';
import { pagesClient } from '../pages-client-avatar.mjs?v=presence-checked1-shared-session1-reject2-group-media-voice1';
import { installedSocialTransport, targetCoverage } from './installed-transport.mjs';
import { mountSharedWallpaper } from './dm-shared-wallpaper.mjs';
import { mountDmMediaPicker } from './dm-media-picker.mjs';
import { boundedPrivateBody, privateDmMediaTransport } from './dm-media-transport.mjs';
import { createActivityFeed } from './realtime-feed.mjs';
import { bindConversationAvatar } from './conversation-avatar.mjs';
import { bindListAvatars, threadAvatarRevalidator } from './list-avatars.mjs';
import { mountPeerAvatarShare } from './peer-avatar-share.mjs?v=photo-editor2';
import { bindInstalledProfileDecks } from './profile-community-host.mjs';
import { createProfileCommunityNavigation } from './profile-community-navigation.mjs';
import { installedVoiceReleased, installedGroupDmReleased, installedGroupMediaReleased, installedDmMediaReleased, installedPeerAvatarReleased, installedSharedWallpaperReleased } from './group-dm-release.mjs?v=messaging2-media-voice1-enabled1';
(() => {
  const appURL = location.origin === 'https://joinevercraft.com' ? 'https://joinevercraft.com/' : 'https://evercrafting.github.io/evercraft-prototype/';
  if (location.origin + location.pathname !== appURL) return;
  const installedPresenceReleased=true;
  const broker = pagesClient({browser:window,appURL,brokerURL:'https://evercraft-owner-social.evercraft-app.workers.dev',authorizationURL:'https://evercraft-owner-social.evercraft-app.workers.dev',authorizationPath:'/auth/pages-social',enablePresence:installedPresenceReleased,enableGroupDm:installedGroupDmReleased,enableGroupMedia:installedGroupMediaReleased,enableVoice:installedVoiceReleased,enableDmMedia:installedDmMediaReleased,enablePeerAvatar:installedPeerAvatarReleased,enableSharedWallpaper:installedSharedWallpaperReleased});
  const voiceTransport=privateVoiceTransport({enabled:installedVoiceReleased&&typeof broker.voiceRequest==='function',request:broker.voiceRequest});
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
    search:'<circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 4 4"/>',
    scan:'<path d="M9 4H5a1 1 0 0 0-1 1v4m11-5h4a1 1 0 0 1 1 1v4M4 15v4a1 1 0 0 0 1 1h4m11-5v4a1 1 0 0 1-1 1h-4M7 12h10"/>',
    settings:'<path d="M9.4 3.5 9 6l-2 1.2-2.4-.9L3 9l2 1.7v2.6L3 15l1.6 2.7 2.4-.9L9 18l.4 2.5h3.2L13 18l2-1.2 2.4.9L19 15l-2-1.7v-2.6L19 9l-1.6-2.7-2.4.9L13 6l-.4-2.5z"/><circle cx="11" cy="12" r="2.8"/>',
    requestCheck:'<path d="m5 12 4 4L19 6"/>',
    requestClose:'<path d="m6 6 12 12M18 6 6 18"/>',
    compose:'<path d="M12 5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-6m-8 1 1-4 6-6a2 2 0 0 1 3 3l-6 6-4 1Z"/>',
  };
  function sectionIcon(holder, view) {
    holder.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + sectionArt[view] + '</svg>';
    return holder;
  }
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
  const requestSettingsButton=button('',dialog.querySelector('.social-header-inner')||document.createElement('div'),()=>{
    const returnTab=currentDetail?.requestTab;
    history.pushState({...history.state,[friendPanelMarker]:'request-settings'},'',hash('friends'));
    void open('friends',{panel:'request-settings',returnTab,focus:true});
  });
  requestSettingsButton.classList.add('social-request-gear');
  requestSettingsButton.setAttribute('aria-label','Friend Request Settings');
  requestSettingsButton.hidden=true;
  sectionIcon(requestSettingsButton,'settings');
  let request, currentView, currentDetail, priorHash, originFocus, writeBusy = false;
  let surfaceGeneration=null;
  // Private library mounting must not remove this permanent, independent
  // authenticated dialog. Expose only a root and a verified-session fence,
  // never the broker, session credential, request function or user data.
  Object.defineProperty(window,'EvercraftInstalledSocialSurface',{value:Object.freeze({
    root:dialog,
    isCurrent:()=>dialog.open&&Number.isSafeInteger(surfaceGeneration)&&
      accountSnapshot()?.state==='signed-in'&&accountSnapshot()?.generation===surfaceGeneration,
    withdraw(){
      surfaceGeneration=null;request?.abort();content.replaceChildren();
      currentView=null;currentDetail=null;originFocus=null;returnToDrawer=false;
      if(dialog.open){preserveRouteOnClose=true;dialog.close();}
    }
  })});
  let preserveRouteOnClose = false, returnToDrawer = false, exitMotion;
  let lastEntry = null;
  const entryMarker = 'evercraftSocialEntry';
  const friendPanelMarker = 'evercraftFriendPanel';
  const messagePanelMarker = 'evercraftMessagePanel';
  const profilePanelMarker = 'evercraftSocialProfilePanel';
  const messageDrafts = new Map(), readingPositions=new Map();
  let linkedMessageTrail=false, messageNextView=null;
  let friendReturn = null, profileTrail = null, profileDeckNavigation = null;
  const panelFor = detail => detail?.fromAlert || detail?.panel==='requests' ? 'requests' :
    detail?.panel==='request-settings' ? 'request-settings' :
    detail?.panel==='blocked' ? 'blocked' :
    detail?.panel==='add' || typeof detail==='string' ? 'add' : null;
  const socialRoute = /^#\/account-(profile|friends|messages|inbox)(?:\/sign-in-failed)?$/;
  const safeRoute = route => /^#\/[\w][^\s]*$/.test(route||'')&&!route.startsWith('#/account-') ? route : '#/home';
  let conversationScroll = 0, conversationAnchor = null, conversationFilter = '', conversationUnreadOnly=false, restoreConversationFocus = false;
  const messageMemory = privateThreadMemory();
  const accountSnapshot = () => window.EvercraftAccount?.snapshot?.();
  // A friend's (or my own) shared avatar through the authorized broker: friend-only, no-store, bounded bytes.
  const fetchPeerAvatar=async (peer,asset,rendition,{signal})=>{
    const response=await broker.avatarRequest(peer,asset,rendition,{signal});
    if(!response.ok||!response.headers.get('Cache-Control')?.includes('no-store'))return null;
    const type=response.headers.get('Content-Type');
    if(!asset&&type!=='application/json')return null;
    if(asset&&!['image/jpeg','image/png','image/webp','image/gif'].includes(type))return null;
    const chunks=await boundedPrivateBody(response,asset?(rendition==='still'?128:512)*1024:2048,signal);
    const blob=new Blob(chunks,{type});
    return asset?blob:JSON.parse(await blob.text());
  };
  const listAvatarServices=installedPeerAvatarReleased&&typeof broker.avatarRequest==='function'?{
    getGrant:(peer,options)=>fetchPeerAvatar(peer,undefined,undefined,options),
    fetchPhoto:(peer,asset,options)=>fetchPeerAvatar(peer,asset,'original',options),
    fetchUploaded:(peer,asset,options)=>fetchPeerAvatar(peer,asset,options.still?'still':'original',options),
  }:null;
  const shareProfileAvatar=listAvatarServices&&typeof broker.avatarShareRequest==='function'
    ? ({target,data,signal,compact,picker,pickerButton})=>mountPeerAvatarShare({container:target,enabled:true,signal,compact,picker,pickerButton,request:broker.avatarShareRequest,
        readOwn:({signal})=>fetchPeerAvatar(data.id,undefined,undefined,{signal}),
        ownPhoto:(asset,{signal,still})=>fetchPeerAvatar(data.id,asset,still?'still':'original',{signal})})
    : undefined;
  let statusSession;
  function statusSource(){
    const a=accountSnapshot();
    if(!installedPresenceReleased||a?.state!=='signed-in')return null;
    if(statusSession?.generation===a.generation)return statusSession;
    statusSession?.controller.abort();
    const controller=new AbortController();
    const session={signal:controller.signal,isCurrent:()=>accountSnapshot()?.state==='signed-in'&&accountSnapshot()?.generation===a.generation};
    const source=mountPresenceLifecycle({client:broker,session,document,window});
    return statusSession={generation:a.generation,controller,session,source};
  }
  function showStatus(host,peer){
    // Header nodes are reused across Social views, so DOM removal alone is not a lifetime boundary.
    const viewSignal=request?.signal;
    if(viewSignal?.aborted)return;
    const own=statusSource();
    if(own?.source){
      const detach=mountPeerPresence({host,peer,...own});
      if(typeof detach==='function')viewSignal?.addEventListener('abort',detach,{once:true});
    }
  }
  if(installedPresenceReleased)mountOwnPresence({document,statusSource});
  observeAccountProfile({api,snapshot:accountSnapshot,extend:shareProfileAvatar});
  const usernameSetup=installUsernameSetup({api,snapshot:accountSnapshot,refresh:()=>window.EvercraftAccount?.getStatus({force:true})});
  let lastAccount = accountSnapshot();
  // WebKit gives modal autofocus a focus ring even after a touch.
  // Switch back before keyboard navigation so focus stays visible.
  dialog.addEventListener('pointerdown',()=>dialog.dataset.pointing='true',true);
  dialog.addEventListener('keydown',event=>{
    // Software keyboards also dispatch keydown (including Process during IME).
    if(!event.isComposing&&/^(Tab|ArrowLeft|ArrowRight|ArrowUp|ArrowDown|Home|End)$/.test(event.key))
      delete dialog.dataset.pointing;
  },true);
  let viewportFrame;
  const syncViewport = () => {
    const viewport=window.visualViewport;
    if(!dialog.open||!viewport?.height)return;
    // Browser magnification already pans and scales the entire layout. Keep
    // the last keyboard geometry until zoom returns to normal.
    const {height,offsetTop,scale}=viewport;
    if(Math.abs(scale-1)>.01)return;
    const keyboard=innerHeight-height>100;
    const top=Math.max(0,offsetTop);
    dialog.style.setProperty('--social-safe-height',height+'px');
    dialog.style.setProperty('--chat-offset',top+'px');
    dialog.toggleAttribute('data-keyboard',keyboard);
  };
  const queueViewport=()=>{
    if(!dialog.open||viewportFrame)return;
    viewportFrame=requestAnimationFrame(()=>{viewportFrame=0;syncViewport();});
  };
  window.addEventListener('resize',queueViewport);
  window.visualViewport?.addEventListener('resize',queueViewport);
  window.visualViewport?.addEventListener('scroll',queueViewport);
  window.addEventListener('evercraft:account-changed', () => {
    const next = accountSnapshot();
    const lastVerifiedState=lastAccount?.state;
    const changed = lastVerifiedState !== next?.state || lastAccount?.generation !== next?.generation;
    lastAccount = next;
    messageMemory.check(next);
    if (changed) {
      statusSession?.controller.abort();statusSession=null;
      clearOverview();
      if(next?.state==='signed-in') warmOverview();
      conversationScroll = 0;
      conversationAnchor = null;
      conversationFilter = '';conversationUnreadOnly=false;
      friendReturn = null; profileTrail = null;
      if(history.state?.[profilePanelMarker]){
        const nextState={...history.state};delete nextState[profilePanelMarker];delete nextState[messagePanelMarker];
        history.replaceState(nextState,'',location.href);
      }
      messageNextView = null;
      messageDrafts.clear();readingPositions.clear();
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
    const clearHost=node('div',null,parent,{class:'social-search-clear-field'});
    const wrapper = node('label', null, clearHost, {class:'search social-search-field'});
    sectionIcon(node('span',null,wrapper,{'aria-hidden':'true'}),'search');
    const input = node('input', null, wrapper, {
      type:'search', placeholder:label, 'aria-label':label, maxlength:'80', autocomplete:'off',
      enterkeyhint:'search', class:'social-search'
    });
    input.value = value;
    bindSocialSearchClear(input,clearHost,{signal:request?.signal});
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
  // A Friends or Messages row's initials, marked for that verified friend's shared avatar when the bundle is on.
  function friendAvatar(parent,peer,name,className) {
    return node('span',initials(name),parent,{class:className,'aria-hidden':'true',
      ...(listAvatarServices&&typeof peer==='string'&&{'data-friend-avatar':initials(name),'data-friend-avatar-peer':peer})});
  }
  const overview = new Map();
  let preparedInviteQr;
  function clearOverview() {
    for (const entry of overview.values()) entry.controller.abort();
    overview.clear();
    preparedInviteQr=null;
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
        entry.expires = Date.now() + (view==='own-code' ? 60000 : 10000);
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
  function prepareInviteQr(link) {
    if(preparedInviteQr?.link===link)return preparedInviteQr.image;
    const image=import('../vendor/qrcode.mjs').then(async ({default:createQr})=>{
      const code=createQr(0,'M');
      code.addData(link);
      code.make();
      const artwork=new Image(200,200);
      artwork.alt='Your Evercraft friend invite QR code';
      artwork.src=code.createDataURL(5,20);
      await artwork.decode();
      return artwork;
    }).catch(error=>{
      if(preparedInviteQr?.image===image)preparedInviteQr=null;
      throw error;
    });
    preparedInviteQr={link,image};
    return image;
  }
  function warmFriendInvite() {
    if(!coverage.friendCode || accountSnapshot()?.state!=='signed-in')return;
    void readOverview('own-code').then(value=>{
      const link=friendInviteLink(value);
      if(link)return prepareInviteQr(link);
    }).catch(()=>{});
    void readOverview('profile').catch(()=>{});
  }
  async function query(view, params = {}, signal = request?.signal) {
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
      const message = button('Message', parent, () => options.onMessage ? options.onMessage() : void open('messages', person.id));
      message.dataset.socialAction='message';
      if(options.labelPeer) message.setAttribute('aria-label','Message '+person.display_name);
    }
    for (const action of options.compactRequest && person.relationship === 'incoming' ? ['decline','accept'] : ops) {
      if ((action === 'remove' && !options.allowRemove)||(action==='send'&&options.disableSend)) continue;
      const compact = options.compactRequest && ['accept','decline','cancel'].includes(action);
      const actionHost=action==='remove' && options.dangerHost ? options.dangerHost : parent;
      const progress = node('span', '', options.statusHost || parent, { class:'social-action-state', role:'status' });
      const control = button(compact ? '' : labels[action], actionHost, async () => {
        if (writeBusy || control.disabled) return;
        if (action === 'remove' && !window.confirm('Remove this friend?')) return;
        const started = request;
        writeBusy = true;
        control.disabled = true;
        control.setAttribute('aria-busy','true');
        if (!compact) control.textContent = action==='send' ? 'Sending…' : 'Working…';
        progress.textContent = compact ? 'Working…' : '';
        function confirmed(label,message,relationship) {
          if (!compact) control.textContent = label;
          progress.textContent = message;
          control.removeAttribute('aria-busy');
          if(relationship&&typeof options.onRelationshipChanged==='function'){
            options.onRelationshipChanged({...person,relationship},message);
            return true;
          }
          return false;
        }
        try {
          await api('/api/home-screen/social',{operation:'friend',action,peer:person.id,code:options.code},started?.signal);
          if (request!==started||started?.signal.aborted) return;
          window.dispatchEvent(new Event('evercraft:social-action-saved'));
          if(action==='send') {
            confirmed('Pending','Friend request sent.','outgoing');
            return;
          }
          if(confirmed({accept:'Accepted',decline:'Declined',cancel:'Canceled',remove:'Removed'}[action]||'Saved',
            {accept:'Friend request accepted.',decline:'Friend request declined.',cancel:'Friend request canceled.',remove:'Friend removed.'}[action]||'Friend list updated.',
            action==='accept'?'friend':'none'))return;
          await open(currentView, currentView==='friends' && panelFor(currentDetail)==='requests' ? {...currentDetail, panel:'requests',peer:undefined} : undefined);
        } catch (error) {
          if (request!==started||started?.signal.aborted) return;
          // A response can be lost after the server creates the request. Verify
          // the existing peer status before exposing Retry.
          if (action==='send'&&error.status!==401&&error.status!==403) {
            try {
              const verified = (await query('friends')).find(item=>item.id===person.id);
              if(request!==started||started?.signal.aborted)return;
              if(verified?.relationship==='outgoing'){confirmed('Pending','Friend request is pending.','outgoing');return;}
              if(verified?.relationship==='friend'){confirmed('Friends','You’re already friends.','friend');return;}
              if(verified?.relationship==='incoming'){confirmed('Review requests','This person has sent you a request.','incoming');return;}
            } catch { if (request!==started||started?.signal.aborted) return; }
          }
          if (!compact) control.textContent = labels[action];
          control.removeAttribute('aria-busy');
          control.disabled = false;
          progress.textContent = error.status===401 ? 'Sign back in to resume.'
            : error.status===403 ? 'This action isn’t available for this account.'
            : 'Couldn’t confirm this change. Try again.';
        } finally { writeBusy=false; }
      });
      control.dataset.socialAction=action;
      if(options.labelPeer) control.setAttribute('aria-label',labels[action]+' '+person.display_name);
      if(compact) {
        control.classList.add('social-request-icon');
        control.setAttribute('data-request-action',action);
        control.setAttribute('title',labels[action]);
        sectionIcon(control,action==='accept' ? 'requestCheck' : 'requestClose');
      }
    }
    if(options.allowBlock && person.relationship!=='self'){
      const progress=node('span','',options.statusHost||parent,{class:'social-action-state',role:'status'});
      const control=button('Block',options.dangerHost||parent,async()=>{
        if(writeBusy||control.disabled)return;
        const label=person.display_name||'this player';
        if(!window.confirm('Block '+label+'? This removes the friendship and hides profiles and messages in both directions.'))return;
        const started=request;
        writeBusy=true;control.disabled=true;control.setAttribute('aria-busy','true');control.textContent='Blocking…';
        try{
          await api('/api/home-screen/social',{operation:'block',peer:person.id,blocked:true},started?.signal);
          if(request!==started||started?.signal.aborted)return;
          window.dispatchEvent(new Event('evercraft:social-action-saved'));
          progress.textContent='Blocked.';
          if(options.onBlock)options.onBlock();
          else await open('friends');
        }catch(error){
          if(request!==started||started?.signal.aborted)return;
          control.disabled=false;control.removeAttribute('aria-busy');control.textContent='Block';
          progress.textContent=error.status===401?'Sign back in to resume.':error.status===403?'Blocking is unavailable for this account.':'Couldn’t confirm the block. Try again.';
        }finally{writeBusy=false;}
      });
      control.classList.add('social-danger');
      control.setAttribute('aria-label','Block '+person.display_name);
    }
  }
  function currentProfileTrail(){
    return profileTrail?.generation===accountSnapshot()?.generation ? profileTrail : null;
  }
  function openPeerProfile(person,filter){
    const panel=panelFor(currentDetail);
    profileTrail={peer:person.id,panel,requestTab:currentDetail?.requestTab==='outgoing'?'outgoing':'incoming',
      filter:filter?.value||'',y:scrollbox.scrollTop,generation:accountSnapshot()?.generation};
    history.pushState({...history.state,[profilePanelMarker]:true},'',hash('profile'));
    void open('profile',person.id);
  }
  function returnToProfileList(){
    const trail=currentProfileTrail();
    if(!trail){void open('friends');return;}
    const detail={...(trail.panel==='requests'?{panel:'requests',requestTab:trail.requestTab}:{}),
      restoreProfile:trail};
    void open('friends',detail);
  }
  async function showProfile(peer) {
    const viewing=request;
    const profile = peer && !coverage.peerProfile
      ? ((await query('friends')).find(person => person.id === peer) || null)
      : await query('profile', peer ? { peer } : {});
    viewing.signal.throwIfAborted();
    if (!profile || (peer && profile.id!==peer)) { intro('profile', 'empty', 'No profile details are available here.'); return; }
    const card = node('section', null, content, { class: 'social-card social-profile social-player-profile','aria-labelledby':'social-profile-name' });
    let profileDecks;
    const initialAccount=accountSnapshot();
    const navigation=createProfileCommunityNavigation({window,scrollport:scrollbox,headerBack:exitButton,
      headerTitle:title,signal:viewing.signal,isProfileCurrent:()=>request===viewing&&dialog.open&&
        currentView==='profile'&&!viewing.signal.aborted&&card.isConnected&&initialAccount?.state==='signed-in'&&
        accountSnapshot()?.state==='signed-in'&&accountSnapshot()?.generation===initialAccount.generation});
    profileDeckNavigation=navigation;
    viewing.signal.addEventListener('abort',()=>{if(profileDeckNavigation===navigation)profileDeckNavigation=null;},{once:true});
    function paint(person,confirmation=''){
      if(viewing.signal.aborted||request!==viewing)return;
      const hadFocus=card.contains(document.activeElement);
      profileDecks?.dispose();
      card.replaceChildren();
      const identity=node('div',null,card,{class:'social-profile-identity'});
      const avatar=node('div',null,identity,{class:'social-profile-avatar'});
      if(peer&&person.relationship==='friend'){
        friendAvatar(avatar,person.id,person.display_name,'social-avatar');
        showStatus(avatar,person.id);
      }else node('span',initials(person.display_name),avatar,{class:'social-avatar','aria-hidden':'true'});
      const name=node('h3',person.display_name,identity,{id:'social-profile-name',tabindex:'-1'});
      if(person.handle)node('p','@'+person.handle,identity,{class:'social-profile-handle'});
      const label={friend:'Friends',incoming:'Sent you a request',outgoing:'Request pending',self:'Your profile'}[person.relationship];
      if(label)node('p',label,identity,{class:'social-profile-relationship'});
      if(typeof person.bio==='string'&&person.bio.trim()&&(person.relationship==='friend'||person.relationship==='self'||person.discoverable===true))
        node('p',person.bio,card,{class:'social-bio'});
      const actions=node('div',null,card,{class:'social-profile-actions'});
      const feedback=node('div',null,card,{class:'social-profile-feedback'});
      if(confirmation)node('p',confirmation,feedback,{class:'social-player-confirmation',role:'status'});
      if(person.relationship==='self'){
        button('Edit Profile',actions,()=>{closeSocial();location.hash='#/profile/edit';}).dataset.socialAction='edit-profile';
      }else{
        // Relationship controls and account-safety controls have intentionally different groups.
        const safety=node('details',null,card,{class:'social-profile-safety'});
        node('summary',person.relationship==='friend'?'Manage friendship':'Privacy & safety',safety);
        const safetyActions=node('div',null,safety,{class:'social-profile-safety-actions'});
        renderActions(person,actions,{
          allowRemove:true,allowBlock:coverage.blockPrivacy,dangerHost:safetyActions,statusHost:feedback,
          ...(person.relationship==='none'&&person.accepts_requests===false&&{disableSend:true}),
          onRelationshipChanged(next,message){paint(next,message);},
          onMessage(){
            if(currentProfileTrail()&&history.state?.[profilePanelMarker]){
              markMessagePanel('thread');
            }
            void open('messages',person.id);
          },
          onBlock(){
            if(currentProfileTrail()&&history.state?.[profilePanelMarker])history.back();
            else void open('friends');
          }
        });
        if(person.relationship==='none'&&person.accepts_requests===false)
          node('p','This player isn’t accepting friend requests.',feedback,{class:'social-copy'});
      }
      // Only the admitted shared community bootstrap can connect this shelf.
      // The existing exact profile.read remains the creator/visibility proof.
      if(!peer||coverage.peerProfile){
        const account=accountSnapshot();
        profileDecks=bindInstalledProfileDecks({container:card,profile:person,window,navigation,
          signal:viewing.signal,isCurrent:()=>request===viewing&&!viewing.signal.aborted&&
            account?.state==='signed-in'&&accountSnapshot()?.state==='signed-in'&&
            accountSnapshot()?.generation===account.generation,
          readProfile:(_creator,{signal})=>query('profile',peer?{peer}:{},signal)});
      }
      if(hadFocus)(actions.querySelector('button:not(:disabled)')||name).focus({preventScroll:true});
    }
    paint(profile);
  }
  function openFriendPanel(panel, filter) {
    friendReturn = {panel, y:scrollbox.scrollTop, filter:filter?.value || '', generation:accountSnapshot()?.generation};
    history.pushState({...history.state,[friendPanelMarker]:panel},'',hash('friends'));
    void open('friends',{panel, focus:true});
  }
  async function showAddFriend(invite) {
    const viewing = request;
    const current = () => request===viewing&&!viewing.signal.aborted;
    const socialInvite = typeof invite==='string' ? formatFriendCode(invite) : pendingInvite();
    const codeRead = coverage.friendCode ? readOverview('own-code').catch(() => null) : null;
    const qrProfileRead = codeRead ? readOverview('profile').catch(() => null) : null;
    let stopConnectCamera=()=>{};
    const add = node('section', null, content, { class:'social-card social-add social-add-page social-friend-connect' });
    const head = node('div',null,add,{class:'social-friend-connect-heading'});
    node('p','Search or scan a friend’s QR code.',head,{class:'social-copy'});
    const requests=button('Requests',head,()=>{
      history.pushState({...history.state,[friendPanelMarker]:'requests'},'',hash('friends'));
      void open('friends',{panel:'requests',focus:true});
    });
    requests.setAttribute('aria-label','Friend requests');
    const refreshRequestCount=()=>void readOverview('friends').then(people=>{
      if(!current()||!Array.isArray(people))return;
      const incoming=people.filter(person=>person.relationship==='incoming').length;
      requests.querySelector('.social-count')?.remove();
      requests.setAttribute('aria-label',incoming?'Friend requests, '+incoming+' received':'Friend requests');
      if(incoming)node('span',String(incoming),requests,{class:'social-count','aria-hidden':'true'});
    }).catch(()=>{});
    refreshRequestCount();
    const friendState = node('p', '', add, { class:'social-copy social-connect-status', role:'status' });
    if (coverage.friendLookup) {
      const find=node('section',null,add,{class:'social-connect-card','aria-labelledby':'social-connect-find-heading'});
      node('h3','Find someone',find,{class:'social-add-heading',id:'social-connect-find-heading'});
      const camera = node('section', null, find, { class:'social-scanner',id:'social-connect-camera',hidden:'' });
      let scan;
      const stopCamera = () => { scan?.abort(); scan = undefined; camera.hidden = true; scanToggle.setAttribute('aria-expanded', 'false'); };
      const scanToggle = button('Scan friend QR',find,() => {
        if (scan) { stopCamera(); return; }
        scan = new AbortController();
        camera.hidden = false;
        scanToggle.setAttribute('aria-expanded', 'true');
        void scanFriendCamera({ video, signal: scan.signal, found(code) {
          stopCamera();
          lookup.value = code;
          lookupClear.sync();
          friendState.textContent = 'Code scanned. Finding your friend…';
          form.requestSubmit();
        }, failed(message) {
          stopCamera();
          friendState.textContent = message;
          lookup.focus();
        }});
      });
      scanToggle.classList.add('social-connect-scan');
      const cameraIcon=sectionIcon(document.createElement('span'),'scan');
      scanToggle.prepend(cameraIcon);
      stopConnectCamera=stopCamera;
      scanToggle.setAttribute('aria-expanded', 'false');
      scanToggle.setAttribute('aria-controls','social-connect-camera');
      find.append(camera);
      const video = node('video', null, camera, { autoplay:'',muted:'',playsinline:'','aria-label':'Friend QR camera preview' });
      video.muted = true;
      button('Close camera', camera, () => { stopCamera(); scanToggle.focus(); });
      viewing.signal.addEventListener('abort', stopCamera, { once:true });
      window.addEventListener('pagehide', stopCamera, { signal:viewing.signal });
      document.addEventListener('visibilitychange', () => { if (document.hidden) stopCamera(); }, { signal:viewing.signal });
      const form = node('form', null, find,{class:'social-connect-lookup'});
      const lookupHost=node('div',null,form,{class:'social-search-clear-field'});
      const lookup = field(lookupHost, 'Friend code, link, or @username', { maxlength:350,required:'',autocapitalize:'none',autocomplete:'off',spellcheck:'false',placeholder:'@username, friend code, or link',enterkeyhint:'search' });
      const lookupClear=bindSocialSearchClear(lookup,lookupHost,{signal:viewing.signal,active:current});
      const lookupSubmit=node('button','Find',form,{type:'submit',class:'btn',hidden:''});
      const syncLookupSubmit=()=>{lookupSubmit.hidden=!lookup.value.trim();};
      lookup.addEventListener('input',syncLookupSubmit);
      const match = node('div', null, find, { class:'social-friend-match','aria-live':'polite' });
      // Direct search is the first action; preserve matching keyboard and visual order.
      find.insertBefore(form,scanToggle);
      find.insertBefore(match,scanToggle);
      // Keep lookup on the existing authorized exact-match service. No prefix
      // enumeration, speculative code/link searches or friend writes.
      let lookupRevision=0, lookupTimer, lookupController, lastLookup;
      const stopLookup=()=>{
        clearTimeout(lookupTimer);
        lookupTimer=undefined;
        lookupController?.abort();
        lookupController=undefined;
        lastLookup=undefined;
        lookupRevision++;
        match.replaceChildren();
      };
      viewing.signal.addEventListener('abort',stopLookup,{once:true});
      const runLookup=async ({automatic=false}={})=>{
        clearTimeout(lookupTimer);
        lookupTimer=undefined;
        const value=lookup.value.trim();
        syncLookupSubmit();
        const exactCode=parseFriendInvite(value);
        const handle=usernameHandle(value);
        const term=exactCode||(handle&&'@'+handle);
        if(automatic&&(exactCode||!/^@?[a-z0-9_]{3,24}$/i.test(value)))return;
        if(!term){
          stopLookup();
          if(!automatic)node('p','Enter an Evercraft friend code, link, or username.',match);
          return;
        }
        if(lastLookup===term)return; // Enter/Find during a live request must not duplicate it.
        stopLookup();
        lastLookup=term;
        const revision=lookupRevision;
        const controller=new AbortController();
        lookupController=controller;
        const valid=()=>current()&&!controller.signal.aborted&&revision===lookupRevision&&value===lookup.value.trim();
        node('p','Looking…',match);
        try{
          const person=await query('find',{q:term},controller.signal);
          if(!valid())return;
          match.replaceChildren();
          if(person?.id&&person.display_name){
            // The result stays in this search: exact-server relationship state,
            // no fabricated recommendations or broader account enumeration.
            const renderPlayer=(player,message='')=>{
              if(!valid())return;
              const restoreFocus=match.contains(document.activeElement);
              match.replaceChildren();
              const result=node('section',null,match,{class:'social-player-result','data-relationship':player.relationship||'unknown','aria-labelledby':'social-player-result-name'});
              const card=node('div',null,result,{class:'social-connect-preview'});
              if(player.relationship==='friend')friendAvatar(card,player.id,player.display_name,'social-avatar social-avatar-small');
              else node('span',initials(player.display_name),card,{class:'social-avatar social-avatar-small','aria-hidden':'true'});
              const identity=node('div',null,card,{class:'social-player-identity'});
              node('h4',player.display_name,identity,{id:'social-player-result-name',tabindex:'-1'});
              if(player.handle)node('span','@'+player.handle,identity,{class:'social-copy'});
              const relationship={friend:'Friends',outgoing:'Request pending',incoming:'Sent you a request',self:'Your profile'}[player.relationship];
              if(relationship)node('span',relationship,identity,{class:'social-player-relationship'});
              if(typeof player.bio==='string'&&player.bio.trim()&&(player.discoverable===true||player.relationship==='friend'||player.relationship==='self'))
                node('p',player.bio,result,{class:'social-player-bio'});
              const actions=node('div',null,result,{class:'social-contact-actions social-player-actions'});
              const feedback=node('div',null,result,{class:'social-player-feedback'});
              if(message)node('p',message,feedback,{class:'social-player-confirmation',role:'status'});
              if(player.relationship==='none'&&player.accepts_requests===false&&!exactCode)
                node('p','This player isn’t accepting friend requests.',feedback,{class:'social-copy'});
              else renderActions(player,actions,{code:exactCode||undefined,statusHost:feedback,onRelationshipChanged(next,confirmation){
                if(!valid())return;
                if(player.relationship==='incoming')refreshRequestCount();
                renderPlayer(next,confirmation);
              }});
              if(restoreFocus)(actions.querySelector('.btn:not(:disabled)')||identity.querySelector('h4'))?.focus({preventScroll:true});
            };
            renderPlayer(person);
          }else node('p','No match. Check the username, code, or link and try again.',match);
          if(exactCode&&exactCode===pendingInvite())forgetInvite();
        }catch(error){
          if(valid()){
            lastLookup=undefined;
            match.replaceChildren();
            node('p',error?.status===429?'Too many lookups. Wait a moment and try again.':'Couldn’t look up this friend. Try again.',match);
          }
        }
      };
      const scheduleLookup=()=>{
        stopLookup();
        const value=lookup.value.trim();
        if(/^@?[a-z0-9_]{3,24}$/i.test(value)&&!parseFriendInvite(value))
          lookupTimer=setTimeout(()=>void runLookup({automatic:true}),650);
      };
      lookup.addEventListener('input',event=>{
        if(event.isComposing){stopLookup();return;}
        scheduleLookup();
      });
      lookup.addEventListener('compositionend',scheduleLookup);
      form.addEventListener('submit',event=>{
        event.preventDefault();
        void runLookup();
      });
      if (socialInvite) { lookup.value = socialInvite; lookupClear.sync(); form.requestSubmit(); }
    } else {
      node('p','Friend lookup is not available in this build.',add);
    }
    if (codeRead) {
      const sharePanel=node('section',null,add,{class:'social-share-panel social-connect-card','aria-labelledby':'social-connect-own-heading'});
      node('h3','My friend code',sharePanel,{class:'social-add-heading',id:'social-connect-own-heading'});
      const codeState=node('p','Loading your friend code…',sharePanel,{class:'social-copy',role:'status'});
      // The profile renderer only uses this device's existing self avatar. Keep
      // the same image element and selected picture source for the actual sheet.
      const avatarWarmup=node('div',null,sharePanel,{hidden:'','aria-hidden':'true'});
      const ownerAvatar=node('span',null,avatarWarmup,{class:'social-connect-qr-avatar','aria-hidden':'true'});
      let localAvatar;
      try { localAvatar=window.EvercraftLocalChatAvatar?.(); } catch {}
      if(localAvatar instanceof Element){
        ownerAvatar.append(localAvatar);
        const avatarImage=localAvatar.querySelector('img');
        if(avatarImage){
          avatarImage.loading='eager';
          void avatarImage.decode?.().catch(()=>{});
        }
      }else ownerAvatar.textContent=initials(accountSnapshot()?.name||'You');
      void codeRead.then(code=>{
        if (!current()) return;
        const ownerCode=formatFriendCode(code);
        const link=ownerCode?friendInviteLink(ownerCode):null;
        if (!link) { avatarWarmup.remove();codeState.textContent='Your friend code couldn’t load. Reopen Add a friend to try again.'; return; }
        codeState.remove();
        const own = node('p', null, sharePanel, { class:'social-copy social-connect-code' });
        node('code',ownerCode.match(/.{4}/g).join('-'),own,{'aria-label':'Your friend code'});
        const tools = node('div', null, sharePanel, { class:'social-friend-tools' });
        const qr = node('dialog',null,sharePanel,{class:'social-connect-qr',id:'social-connect-own-qr','aria-labelledby':'social-connect-qr-title'});
        const shade = node('div',null,qr,{class:'social-connect-qr-shade','aria-hidden':'true'});
        const card = node('section',null,qr,{class:'social-connect-qr-card'});
        const identity = node('div',null,card,{class:'social-connect-qr-identity'});
        identity.append(ownerAvatar);
        avatarWarmup.remove();
        const identityName = node('h3','My friend code',identity,{id:'social-connect-qr-title'});
        const canvas = node('div',null,card,{class:'social-connect-qr-frame'});
        node('p','Ask your friend to scan this with EverCraft.',card,{class:'social-copy'});
        void qrProfileRead.then(profile=>{
          if(!current()||profile?.relationship!=='self')return;
          const {handle}=profile;
          if(typeof handle!=='string'||usernameHandle(handle)!==handle)return;
          identityName.textContent='@'+handle;
          if(!(localAvatar instanceof Element))ownerAvatar.textContent=initials(handle);
        });
        let closeTimer=0,motionVersion=0,backdropPress=false;
        const closeCode=()=>{
          if(!qr.open||qr.dataset.motion!=='open')return;
          const version=++motionVersion;
          qr.dataset.motion='closed';
          const finish=()=>{
            if(version!==motionVersion||!qr.open)return;
            clearTimeout(closeTimer);
            closeTimer=0;
            qr.close();
          };
          const duration=window.matchMedia('(prefers-reduced-motion: reduce)').matches?0:200;
          if(duration)closeTimer=setTimeout(finish,duration);
          else finish();
        };
        const closeButton=button('Close QR',card,closeCode);
        closeButton.autofocus=true;
        const qrToggle = button('Show my QR',tools,()=>{
          if(qr.open&&qr.dataset.motion==='open')return;
          ++motionVersion;
          clearTimeout(closeTimer);
          closeTimer=0;
          stopConnectCamera();
          if(!qr.open){
            qr.dataset.motion='closed';
            qr.showModal();
            // Commit the closed geometry before requesting the first transition.
            // The shade and the sheet then share one native top-layer lifecycle.
            void card.offsetHeight;
          }
          qr.dataset.motion='open';
          qrToggle.setAttribute('aria-expanded','true');
          closeButton.focus({preventScroll:true});
        });
        qrToggle.disabled=true;
        void prepareInviteQr(link).then(image=>{
          if(!current())return;
          canvas.append(image);
          qrToggle.disabled=false;
        }).catch(()=>{
          if(!current())return;
          qrToggle.remove();
          node('p','QR unavailable. Copy your code or link instead.',sharePanel,{role:'status'});
        });
        viewing.signal.addEventListener('abort',()=>{
          ++motionVersion;
          clearTimeout(closeTimer);
          if(qr.open)qr.close();
        },{once:true});
        qr.addEventListener('cancel',event=>{event.preventDefault();event.stopPropagation();closeCode();});
        qr.addEventListener('pointerdown',event=>{backdropPress=event.target===shade;});
        qr.addEventListener('click',event=>{if(event.target===shade&&backdropPress)closeCode();backdropPress=false;});
        qr.addEventListener('close',()=>{
          // A close event can be delivered after a programmatic reopen.
          if(qr.open)return;
          backdropPress=false;
          qrToggle.setAttribute('aria-expanded','false');
          if(current()&&qrToggle.isConnected)qrToggle.focus({preventScroll:true});
        });
        qrToggle.setAttribute('aria-expanded','false');
        qrToggle.setAttribute('aria-controls','social-connect-own-qr');
        qrToggle.setAttribute('aria-haspopup','dialog');
        const manual=node('input',null,sharePanel,{readonly:'',hidden:'','aria-label':'Copy friend invite'});
        function reveal(value,label) {
          if(!current())return;
          manual.value=value;
          manual.setAttribute('aria-label',label);
          manual.hidden=false;manual.focus();manual.select();
        }
        const copyPill=node('div',null,sharePanel,{class:'social-connect-copy-pill',role:'status','aria-atomic':'true'});
        let copyTimer=0,copyVersion=0;
        viewing.signal.addEventListener('abort',()=>clearTimeout(copyTimer),{once:true});
        async function copy(value,shortLabel) {
          const version=++copyVersion;
          clearTimeout(copyTimer);
          copyPill.classList.remove('is-visible');
          copyPill.textContent='';
          try {
            await navigator.clipboard.writeText(value);
            if(!current()||version!==copyVersion)return;
            manual.hidden=true;
            friendState.textContent='';
            copyPill.textContent=shortLabel+' copied';
            copyPill.classList.add('is-visible');
            copyTimer=setTimeout(()=>{
              copyPill.classList.remove('is-visible');
              copyPill.textContent='';
            },1900);
          } catch {
            if(!current()||version!==copyVersion)return;
            reveal(value,shortLabel);
            friendState.textContent='Copy the selected '+shortLabel.toLowerCase()+'.';
          }
        }
        button('Copy code',tools,()=>void copy(ownerCode,'Friend code'));
        button('Copy link',tools,()=>void copy(link,'Friend invite link'));
        if(typeof navigator.share==='function')button('Share invite',tools,async()=>{
          try { await navigator.share({title:'Add me on EverCraft',url:link}); }
          catch(error) { if(error.name!=='AbortError')reveal(link,'Friend invite link'); }
        });
      });
    }
  }
  async function showFriendRequestSettings() {
    const started=request;
    const account=accountSnapshot();
    const live=()=>request===started&&!started.signal.aborted&&account?.state==='signed-in'&&
      accountSnapshot()?.state==='signed-in'&&accountSnapshot().generation===account.generation;
    const group=node('section',null,content,{class:'social-request-settings'});
    node('h3','Who can send you a friend request?',group);
    const label=node('label',null,group,{class:'social-friend-request-preference'});
    const copy=node('span',null,label);
    node('strong','Allow friend requests',copy);
    node('small','Turn off to stop new requests. Existing friends stay connected.',copy);
    const toggle=node('input',null,label,{type:'checkbox',role:'switch','aria-label':'Allow friend requests'});
    toggle.disabled=true;
    const prepared=window.EvercraftAccount?.profileSettings?.();
    const ready=prepared?.relationship==='self'&&typeof prepared.accepts_requests==='boolean';
    const feedback=node('p',ready?'':'Loading setting…',group,{role:'status',class:'social-copy'});
    const readSelf=async()=>{
      const profile=await query('profile');
      if(!live()||profile?.relationship!=='self'||typeof profile.accepts_requests!=='boolean')throw Error('Social settings unavailable');
      return profile;
    };
    let confirmed;
    try {
      confirmed=(ready?prepared:await readSelf()).accepts_requests;
      toggle.checked=confirmed;toggle.disabled=false;feedback.textContent='';
    } catch(error) {
      if(!live())return;
      if(error.status===401||error.status===403)throw error;
      feedback.textContent='Couldn’t load this setting.';
      button('Try again',group,()=>void open('friends',currentDetail));
      return;
    }
    toggle.addEventListener('change',async()=>{
      if(!live())return;
      const next=toggle.checked;
      // Keep the displayed setting at its last confirmed value until readback succeeds.
      toggle.checked=confirmed;toggle.disabled=true;
      feedback.textContent='Saving…';
      try {
        const data=await readSelf();
        const settings={operation:'profile',name:data.display_name,bio:data.bio||'',handle:data.handle||'',
          requests:next,theme:data.theme||'violet',discoverable:Boolean(data.discoverable)};
        await commitVerifiedSocialProfile({api,data,settings,live,signal:started.signal});
        if(!live())return;
        confirmed=next;toggle.checked=confirmed;
        void window.EvercraftAccount?.getStatus?.({force:true});
        feedback.textContent='Saved.';
      } catch {
        if(!live())return;
        feedback.textContent='Couldn’t confirm the change. Reopen settings to check the saved value.';
      } finally {
        if(live())toggle.disabled=false;
      }
    });
  }
  async function showBlockedPeople(){
    const viewing=request;
    const card=node('section',null,content,{class:'social-card social-friend-group social-blocked-people'});
    node('h3','Blocked players',card);
    node('p','Blocked players cannot find your profile, send requests, or open your direct conversation.',card,{class:'social-copy'});
    const rows=node('div',null,card);
    const people=await query('blocks');
    viewing.signal.throwIfAborted();
    list(Array.isArray(people)?people:[],rows,(person,row)=>{
      node('span',initials(person.display_name),row,{class:'social-avatar social-avatar-small','aria-hidden':'true'});
      const identity=node('span',null,row,{class:'social-person'});
      node('strong',person.display_name,identity);
      if(person.handle)node('span','@'+person.handle,identity,{class:'chat-handle'});
      const state=node('span','',row,{class:'social-action-state',role:'status'});
      const control=button('Unblock',row,async()=>{
        if(writeBusy||control.disabled)return;
        writeBusy=true;control.disabled=true;control.setAttribute('aria-busy','true');control.textContent='Unblocking…';
        try{
          await api('/api/home-screen/social',{operation:'block',peer:person.peer,blocked:false},viewing.signal);
          viewing.signal.throwIfAborted();
          window.dispatchEvent(new Event('evercraft:social-action-saved'));
          state.textContent='Unblocked. Add them again to reconnect.';
          const listRoot=row.parentElement;
          row.remove();
          if(listRoot&&!listRoot.children.length){
            listRoot.remove();
            node('p','No blocked players.',rows,{class:'social-copy'});
          }
        }catch(error){
          if(viewing.signal.aborted)return;
          control.disabled=false;control.removeAttribute('aria-busy');control.textContent='Unblock';
          state.textContent=error.status===401?'Sign back in to resume.':'Couldn’t confirm the change. Try again.';
        }finally{writeBusy=false;}
      });
    },'No blocked players.');
  }
  async function showFriends(detail) {
    const viewing = request;
    const panel = panelFor(detail);
    if(panel==='add')return showAddFriend(detail);
    if(panel==='request-settings')return showFriendRequestSettings();
    if(panel==='blocked')return showBlockedPeople();
    let friendFilter, addButton, requestsButton, blockedButton;
    if(!panel){
      const links=node('div',null,content,{class:'social-friend-destinations'});
      if(coverage.friendLookup || coverage.friendCode)
        addButton=button('Add a friend',links,()=>openFriendPanel('add',friendFilter));
      if(addButton)addButton.dataset.socialAction='add-friend';
      requestsButton=button('Requests',links,()=>openFriendPanel('requests',friendFilter));
      requestsButton.dataset.socialAction='requests';
      if(coverage.blockPrivacy){
        blockedButton=button('Blocked',links,()=>openFriendPanel('blocked',friendFilter));
        blockedButton.dataset.socialAction='blocked';
      }
    }
    const people = await readOverview('friends');
    viewing.signal.throwIfAborted();
    const alert = detail?.fromAlert===true ? detail : null;
    const contacts=Array.isArray(people)?people:[];
    const buckets=Object.fromEntries(['friend','incoming','outgoing'].map(state=>[state,contacts.filter(person=>person.relationship===state)]));
    const groups = panel==='requests'
      ? [['incoming', 'Incoming requests', 'No incoming requests.'], ['outgoing', 'Sent requests', 'No pending sent requests.']]
      : [['friend', 'Your friends', 'No friends yet.']];
    const profileRestore=detail?.restoreProfile?.generation===accountSnapshot()?.generation?detail.restoreProfile:null;
    const restored = !panel && friendReturn?.generation===accountSnapshot()?.generation ? friendReturn : null;
    if(!panel)friendReturn=null;
    const incoming=buckets.incoming.length;
    if(requestsButton&&incoming)
      node('span',String(incoming),requestsButton,{class:'social-count','aria-label':incoming+' incoming requests'});
    const requestTabs = panel==='requests' ? node('div',null,content,{class:'social-request-tabs',role:'tablist','aria-label':'Friend requests'}) : null;
    const requestPanels = new Map();
    const activeRequest = !alert && detail?.requestTab==='outgoing' ? 'outgoing' : 'incoming';
    function selectRequest(state,moveFocus=false) {
      for (const [key, view] of requestPanels) {
        const selected=key===state;
        view.tab.setAttribute('aria-selected',String(selected));
        view.tab.setAttribute('tabindex',selected?'0':'-1');
        view.panel.hidden=!selected;
      }
      if (moveFocus) {
        // Use the same history entry; Back still returns to the main Friends list.
        currentDetail={...currentDetail,requestTab:state,fromAlert:false,peer:undefined};
        requestPanels.get(state).tab.focus({preventScroll:true});
      }
    }
    let restoredProfileRow, restoredProfileFallback;
    for (const [state, heading, empty] of groups) {
      const members=buckets[state];
      const group = node('section', null, content, { class: 'social-card social-friend-group' });
      if(requestTabs){
        const tabId='social-request-tab-'+state;
        const panelId='social-request-panel-'+state;
        const label=state==='incoming'?'Received':'Sent';
        const tab=button(label,requestTabs,()=>selectRequest(state,true));
        tab.setAttribute('id',tabId);
        tab.setAttribute('role','tab');
        tab.setAttribute('aria-controls',panelId);
        tab.setAttribute('aria-label',label);
        node('span',String(members.length),tab,{class:'social-count','aria-hidden':'true'});
        node('span',members.length+' pending',requestTabs,{class:'social-inbox-sr-only',id:tabId+'-count'});
        tab.setAttribute('aria-describedby',tabId+'-count');
        tab.addEventListener('keydown',event=>{
          if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
          event.preventDefault();
          selectRequest(event.key==='Home'?'incoming':event.key==='End'?'outgoing':state==='incoming'?'outgoing':'incoming',true);
        });
        group.setAttribute('id',panelId);
        group.setAttribute('role','tabpanel');
        group.setAttribute('aria-labelledby',tabId);
        requestPanels.set(state,{tab,panel:group});
      }
      const groupTitle = node('h3', heading, group, {tabindex:'-1'});
      if(!requestTabs||state===activeRequest)restoredProfileFallback=requestTabs?requestPanels.get(state).tab:groupTitle;
      let focus = groupTitle;
      node('span', String(members.length), groupTitle, { class: 'social-count', 'aria-label': members.length + ' entries' });
      const filter = state==='friend' && members.length ? search(group, 'Search friends',profileRestore?.filter??restored?.filter??'') : null;
      if(filter){friendFilter=filter;}
      const entries = node('div', null, group);
      const renderFriends = () => {
        entries.replaceChildren();
        const visible = filter ? members.filter(person=>matchesSearch(filter.value,person.display_name,person.handle)) : members;
        list(visible, entries, (person, row) => {
          if(state==='friend'){friendAvatar(row,person.id,person.display_name,'social-avatar social-avatar-small');showStatus(row,person.id);}
          else node('span', initials(person.display_name), row, { class: 'social-avatar social-avatar-small', 'aria-hidden': 'true' });
          const compactRequest=state==='incoming' || state==='outgoing';
          if(compactRequest)row.classList.add('social-request-row');
          const profile = button(compactRequest ? '' : person.display_name, row, () => openPeerProfile(person,filter));
          if(profileRestore?.peer===person.id)restoredProfileRow=profile;
          profile.classList.add('social-person');
          if(state==='friend'&&/^[a-z0-9_]{3,24}$/.test(person.handle||'')){
            profile.setAttribute('aria-label',person.display_name);
            node('span','@'+person.handle,profile,{class:'chat-handle'});
          }
          if(compactRequest){
            node('span',person.display_name,profile,{class:'social-request-display-name'});
            const handle=typeof person.handle==='string' ? person.handle.trim() : '';
            if(/^[a-z0-9_]{3,24}$/.test(handle))node('span','@'+handle,profile,{class:'social-request-handle'});
          }
          if (state==='incoming' && alert?.peer===person.id) focus=profile;
          const actions = node('div', null, row, {class:'social-contact-actions'});
          const statusHost=compactRequest ? node('div',null,row,{class:'social-request-action-status'}) : null;
          renderActions(person, actions, { labelPeer: true, compactRequest, statusHost });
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
    if(requestTabs){
      selectRequest(activeRequest);
      if(detail?.focusGear)requestAnimationFrame(()=>{
        if(!viewing.signal.aborted&&!requestSettingsButton.hidden)requestSettingsButton.focus({preventScroll:true});
      });
    }
    if(profileRestore){
      requestAnimationFrame(()=>{
        if(viewing.signal.aborted||!dialog.open)return;
        scrollbox.scrollTop=profileRestore.y;
        const target=restoredProfileRow?.isConnected&&!restoredProfileRow.closest('[hidden]')?restoredProfileRow:restoredProfileFallback;
        target?.focus({preventScroll:true});
      });
    }else if(restored){
      const target=restored.panel==='add' ? addButton : restored.panel==='blocked' ? blockedButton : requestsButton;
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
          friendAvatar(choice,person.id,person.display_name,'social-avatar social-avatar-small');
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
  // Forward plain text only through the same authorized DM send endpoint.
  // Never pass an original message ID, quoted parent, attachment URL or author.
  const forwarding={
    async friends(){
      const list=await query('friends');
      return list.filter(p=>p.relationship==='friend').map(p=>({
        id:p.id,name:p.display_name,
        handle:typeof p.handle==='string'&&usernameHandle(p.handle)===p.handle?p.handle:null
      }));
    },
    async send(peer,body,id,signal){
      const result=await api('/api/home-screen/social?view=thread',{operation:'send',peer,body,id},signal);
      signal.throwIfAborted();
      if(typeof result.data!=='string')throw Error('Delivery unconfirmed');
      overview.get('messages')?.controller.abort();
      overview.delete('messages');
    }
  };
  async function showGroups(create=false,initialPeer) {
    if(!installedGroupDmReleased||typeof broker.groupAction!=='function')return;
    const started=request;
    const [self,people]=await Promise.all([query('profile'),readOverview('friends')]);
    started.signal.throwIfAborted();
    if(self?.relationship!=='self'||typeof self.id!=='string'||!Array.isArray(people))throw Object.assign(Error('No verified account'),{status:401});
    // The group base and current presentation are part of the initial shell.
    // Never inject styles after the group has already painted.
    const groupRoot=node('section',null,content,{class:'social-group-pane group-premium','aria-label':'Group chats'});
    const friendChoices=people.filter(p=>p.relationship==='friend').map(p=>({id:p.id,name:p.display_name}));
    mountGroupDmPane(groupRoot,{
      back:exitButton,forwarding,friendAvatar,reactionRequest:broker.action,
      enabled:true,create,initialPeer,heading:title,viewer:self.id,friendChoices,signal:started.signal,feed:accountFeed(),
      mountPresence:installedPresenceReleased?showStatus:null,
      api:groupDmTransport({enabled:true,enableMedia:installedGroupMediaReleased,action:broker.groupAction}),
      media:privateGroupMediaTransport({enabled:installedGroupMediaReleased&&typeof broker.groupMediaRequest==='function',request:broker.groupMediaRequest}),
      voiceTransport,
      // Shared group wallpaper rides the same release flag as 1:1 shared wallpaper and only exists when the
      // verified broker exposes the bounded wallpaper request (which accepts group paths only with group DMs on).
      wallpaper:installedSharedWallpaperReleased&&typeof broker.wallpaperRequest==='function'
        ? ({menu,canvas,group,signal})=>mountSharedWallpaper({menu,canvas,group,request:broker.wallpaperRequest,signal,enabled:true})
        : null,
    });
  }
  async function showMessages(peer) {
    if(peer?.groups===true&&installedGroupDmReleased)return showGroups(peer.create,peer.initialPeer);
    if(peer?.picker===true)return showNewMessage();
    const started = request;
    const auth = accountSnapshot();
    const validCache = () => {
      const now = accountSnapshot();
      return auth?.state === 'signed-in' && now?.state === 'signed-in' && Number.isSafeInteger(auth.generation) && auth.generation === now.generation;
    };
    if (!peer) {
      const view = node('section', null, content, { class: 'social-card social-conversations', 'aria-label': 'Conversations' });
      const heading = node('div',null,view,{class:'social-inbox-heading'});
      node('h3','Messages',heading);
      const searchField = node('div',null,view,{class:'social-inbox-search'});
      const filter = search(searchField,'Search conversations',conversationFilter);
      if(installedGroupDmReleased){
        const shortcuts=node('div',null,view,{class:'chat-shortcuts'});
        button('Group chats',shortcuts,()=>enterGroups(false));
        button('+ New group',shortcuts,()=>enterGroups(true));
      }
      function enterGroups(create){
        conversationScroll=scrollbox.scrollTop;
        restoreConversationFocus=true;
        markMessagePanel('groups');
        void open('messages',{groups:true,create,focus:true});
      }
      const rows = node('div', null, view);
      let displayed = [], unreadOnly=conversationUnreadOnly;
      const unreadFilter=button('Unread',heading,()=>{
        conversationUnreadOnly=unreadOnly=!unreadOnly;
        unreadFilter.setAttribute('aria-pressed',String(unreadOnly));
        conversationAnchor=null;conversationScroll=scrollbox.scrollTop=0;
        renderList(displayed);
      });
      unreadFilter.classList.add('social-unread-filter');
      unreadFilter.setAttribute('aria-pressed',String(unreadOnly));
      const startNewMessage=()=>{
        conversationScroll=scrollbox.scrollTop;
        conversationAnchor=null;
        restoreConversationFocus=true;
        markMessagePanel('picker');
        void open('messages',{picker:true,focus:true});
      };
      const newMessage=button('',heading,startNewMessage);
      newMessage.classList.add('social-inbox-compose');
      newMessage.setAttribute('aria-label','New message');
      sectionIcon(node('span',null,newMessage),'compose');
      node('span','New message',newMessage,{class:'social-inbox-sr-only'});
      const renderList = data => {
        displayed = data;
        rows.replaceChildren();
        const unreadCount=data.filter(thread=>Number(thread.unread_messages)>0).length;
        unreadFilter.textContent=unreadCount?'Unread · '+unreadCount:'Unread';
        const visible = data.filter(thread=>(!unreadOnly||Number(thread.unread_messages)>0)&&matchesSearch(filter.value,thread.display_name,thread.body));
        if (!visible.length) {
          const filtering=!!filter.value.trim();
          const panel = node('section', null, rows, { class:'social-inbox-empty', 'data-state':'empty' });
          sectionIcon(node('span',null,panel,{class:'social-inbox-empty-icon','aria-hidden':'true'}),filtering?'search':'messages');
          node('h4',filtering ? 'No matching conversations.' : unreadOnly?'No unread conversations.':'No conversations yet.',panel);
          if(filtering||!unreadOnly)node('p',filtering ? 'Try another name or phrase.' : 'Start with someone from your Friends list.',panel);
          if(!filtering&&!unreadOnly)button('Start a conversation',panel,startNewMessage).classList.add('social-inbox-start');
          return;
        }
        list(visible, rows, (thread,row) => {
          const count = Number(thread.unread_messages) || 0;
          const openThread = button('', row, () => {
            conversationScroll = scrollbox.scrollTop;
            restoreConversationFocus=true;
            conversationAnchor = { peer:thread.peer, index:visible.indexOf(thread), top:row.getBoundingClientRect().top-scrollbox.getBoundingClientRect().top };
            markMessagePanel('thread');
            void open('messages',thread.peer);
          });
          openThread.dataset.socialPeer = thread.peer;
          openThread.classList.add('social-conversation-row');
          openThread.dataset.unread=String(count>0);
          friendAvatar(openThread,thread.peer,thread.display_name,'social-avatar social-inbox-avatar');
          showStatus(openThread,thread.peer);
          const main = node('span', null, openThread, { class:'social-conversation-label' });
          node('strong', thread.display_name, main);
          node('span', conversationPreview({...thread,body:plainBody(thread.body)}), main, { class:'social-snippet' });
          const meta = node('span', null, openThread, { class:'social-conversation-meta' });
          const time = timeLabel(thread.sent_at);
          if (time) node('time',time,meta,{ datetime:thread.sent_at });
          if (count > 0) {
            node('span',count+' unread',meta,{class:'social-inbox-sr-only'});
            node('span',null,meta,{class:'social-inbox-unread-dot','aria-hidden':'true'});
          }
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
        // Restore the offset directly when the peer is still at the same rank.
        scrollbox.scrollTop=fallback;
        if(row&&row.parentElement.parentElement.children[anchor.index]!==row.parentElement){
          const delta=row.parentElement.getBoundingClientRect().top-scrollbox.getBoundingClientRect().top-anchor.top;
          scrollbox.scrollTop+=delta;
        }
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
      // A live inbox reuses the same private event feed as open threads.
      watchInbox({signal:started.signal,valid:validCache,feed:accountFeed(),
        read:signal=>query('messages',{},signal),
        apply:next=>{
          messageMemory.writeList(auth,next);
          // Do not reuse an older overview read when reopening this list.
          overview.get('messages')?.controller.abort();
          overview.delete('messages');
          status.textContent='';
          if(JSON.stringify(displayed)===JSON.stringify(next))return;
          const y=scrollbox.scrollTop;
          const old=[...rows.querySelectorAll('[data-social-peer]')];
          const top=scrollbox.getBoundingClientRect().top;
          const first=old.find(el=>el.getBoundingClientRect().bottom>top);
          const anchor=first?{peer:first.dataset.socialPeer,index:old.indexOf(first),top:first.parentElement.getBoundingClientRect().top-top}:null;
          const focusedPeer=rows.contains(document.activeElement)?document.activeElement.dataset.socialPeer:null;
          renderList(next);restoreList(y,anchor);
          if(focusedPeer)[...rows.querySelectorAll('[data-social-peer]')].find(el=>el.dataset.socialPeer===focusedPeer)?.focus({preventScroll:true});
        },
        failed:(_,denied)=>{
          if(!denied){status.textContent='Offline or unavailable. Showing recent conversations.';return;}
          messageMemory.writeList(auth,undefined);
          overview.get('messages')?.controller.abort();overview.delete('messages');
          displayed=[];rows.replaceChildren();filter.disabled=true;unreadFilter.disabled=true;
          unreadFilter.textContent='Unread';
          node('p','Conversations are not available to this account.',rows,{role:'status'});
          button('Retry',rows,()=>void open('messages'));
        }
      });
      return;
    }
    const accessDenied=error=>[401,403,404].includes(error?.status);
    function forgetThread(){
      if(started.signal.aborted||!validCache())return;
      messageMemory.drop(auth,peer);
      // The list and overview also contain private excerpts. Leave unrelated
      // thread histories, pending sends and drafts intact.
      messageMemory.writeList(auth,undefined);
      overview.get('messages')?.controller.abort();
      overview.delete('messages');
      messageDrafts.delete(peer);
      box.clear();
    }
    function closeRestricted(){
      if(started.signal.aborted)return;
      forgetThread();
      avatar?.clear();
      started.abort();
      readingPositions.delete(peer);
      content.removeAttribute('aria-busy');
      content.replaceChildren();title.textContent='Conversation';status.textContent='';
      intro('messages','restricted','This conversation isn’t available.');
    }
    async function threadApi(params){
      try{
        return await api('/api/home-screen/social?' + new URLSearchParams({ view:'thread', peer, ...params }),null,started.signal);
      }catch(error){
        if(mounted&&accessDenied(error))closeRestricted();
        throw error;
      }
    }
    const cached = messageMemory.get(auth,peer);
    const box = messageMemory.outbox(auth,peer);
    let profile, items=[], more=false, mounted=false, refreshAfterAck=false, mutationVersion=0;
    let fitInputNow=()=>{};
    let again=false, refreshSeq=0, appliedSeq=0, ackRefresh=false, ackAgain=false;
    let timeline, older, input, send, localStatus, latest, refreshTimer;
    let checking=false, paging=false, refreshFailures=0, unseen=0, jumpFrame=0;
    const media=privateDmMediaTransport({enabled:installedDmMediaReleased,request:broker.mediaRequest});
    let picker, avatar, voiceView;
    const attachmentUrls=new Set();
    const clearAttachment=url=>{if(attachmentUrls.delete(url))URL.revokeObjectURL(url);};
    started.signal.addEventListener('abort',()=>attachmentUrls.forEach(clearAttachment),{once:true});
    const privateAvatar=(asset,rendition,options)=>fetchPeerAvatar(peer,asset,rendition,options);
    const threadAvatar=threadAvatarRevalidator({getGrant:(_peer,options)=>privateAvatar(undefined,undefined,options),binding:()=>avatar});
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
      if(width>0&&height>0)wrap.style.width='min(68vw,18rem,'+(20*width/height)+'rem)';
      if(type==='image/gif')wrap.dataset.kind='gif';
      return wrap;
    };
    const show=(wrap,url,state)=>{
      let img=wrap.querySelector('img');
      if(!img)img=node('img',null,wrap,{alt:'Message attachment',class:'social-dm-image',decoding:'async'});
      img.draggable=false;
      if(img.src!==url)img.src=url;
      wrap.dataset.state=state;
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
              const target=bubbleNodes.get(record.key)?.row?.querySelector('.social-dm-media');
              if(target&&result.type==='image/gif')target.dataset.kind='gif';
              if(!result.blob){const live=bubbleNodes.get(record.key)?.row?.querySelector('.social-dm-media');if(live){live.dataset.state=cache.thumb?'preview':'ready';live.dataset.still='true';}return;}
              cache.full=holdUrl(result.blob);paint(cache.full,'ready');
              clearAttachment(cache.thumb);cache.thumb=null;
            }catch(error){
              if(stop())return;
              cache.failed=true;cache.started=false;
              // A failed full grant supersedes a racing preview, including remounts.
              const denied=[401,403,404].includes(error.status);
              if(denied)dropMedia(key);
              const live=bubbleNodes.get(record.key)?.row?.querySelector('.social-dm-media');
              if(live){
                if(denied){live.dataset.state='gone';live.replaceChildren();node('span','This attachment is unavailable.',live,{class:'social-dm-media-label'});}
                else{live.dataset.state='failed';button('Couldn’t load. Tap to retry',live,()=>{
                  cache.failed=false;live.remove();mountMedia(bubble,item,friend,record,key);
                });}
              }
            }
          })();
        }
      }
      if(!friend)record.revoke=async()=>{
        if(started.signal.aborted||bubbleNodes.get(record.key)!==record||!wrap.isConnected)return;
        try{
          await media.revoke(item.id,{signal:started.signal});
          if(started.signal.aborted)return;
          dropMedia(key);
          wrap.remove();record.revoke=null;
          await refresh();
        }catch{if(!started.signal.aborted)localStatus.textContent='Couldn’t delete the attachment. Try again.';}
      };
    }
    const readIds=new Set();
    const atLatest=()=>scrollbox.scrollHeight-scrollbox.clientHeight-scrollbox.scrollTop<=36;
    // Remember only identifiers and offsets for recent threads within this account session.
    started.signal.addEventListener('abort',()=>{
      if(!validCache()||!timeline?.isConnected)return;
      readingPositions.delete(peer);
      if(atLatest())return;
      const top=scrollbox.getBoundingClientRect().top;
      const row=[...timeline.querySelectorAll('[data-message-id]')].find(el=>el.getBoundingClientRect().bottom>top);
      if(row)readingPositions.set(peer,{id:row.dataset.messageId,offset:row.getBoundingClientRect().top-top});
      if(readingPositions.size>8)readingPositions.delete(readingPositions.keys().next().value);
    },{once:true});
    const dismissLatest=()=>{
      unseen=0;
      if(latest)latest.hidden=true;
    };
    const markVisibleRead=()=>{
      if(!validCache()||!atLatest()||document.hidden||tools?.covered())return;
      const unread=items.filter(item=>item.sender===peer&&!item.read_at&&!readIds.has(item.id)).map(item=>item.id);
      if(!unread.length)return;
      if(readIds.size>=500)readIds.clear();
      unread.forEach(id=>readIds.add(id));
      void api('/api/home-screen/social?view=thread',{operation:'read',peer,ids:unread},started.signal)
        .catch(error=>{
          if(started.signal.aborted)return;
          if(accessDenied(error))return closeRestricted();
          unread.forEach(id=>readIds.delete(id));
        });
    };
    const receive=async()=>{
      if(started.signal.aborted||document.hidden||navigator.onLine===false||!validCache()||paging)return;
      if(checking){again=true;return;} // a wake-up during a fetch triggers exactly one more fetch
      checking=true;
      try{
        await refresh({incoming:true});
        refreshFailures=0;
        // Same authorized refresh path: a stopped share or lost friendship returns the header and bubbles to initials.
        void threadAvatar.revalidate(peer,{signal:started.signal});
      }catch(error){
        if(started.signal.aborted)return;
        refreshFailures++;
      }finally{checking=false;if(again&&!started.signal.aborted){again=false;void receive();}}
    };
    // The realtime wake-up is the fast path; the timer stays as the safety net (slower while the feed is healthy).
    const feed=media||voiceTransport||installedGroupDmReleased?accountFeed():null;
    const scheduleRefresh=()=>{
      clearTimeout(refreshTimer);
      if(document.hidden||started.signal.aborted)return;
      refreshTimer=setTimeout(async()=>{
        await receive();
        scheduleRefresh();
      },feed?.connected?(feed.dozing?60000:20000):Math.min(25000,4000*2**Math.min(refreshFailures,3)));
    };
    started.signal.addEventListener('abort',()=>{
      clearTimeout(refreshTimer);cancelAnimationFrame(jumpFrame);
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
    let threadRows, emptyThread, tools;
    const renderThread = ({ stickToBottom=false,animateNew=false }={}) => {
      if(!threadRows){
        emptyThread=node('p','Start the conversation.',timeline,{class:'social-thread-empty'});
        threadRows=node('ul',null,timeline);
      }
      const pending=box.visible(items);
      const blocked=new Set();
      const rows=[...items,...pending.map(row=>{
        if(row.state==='error')blocked.add(row.kind);
        const state=row.state==='pending'&&blocked.has(row.kind)?'waiting':row.state;
        return {...row,state,optimistic:true};
      })];
      const active=new Set(),itemElements=[],voiceRows=[];
      emptyThread.hidden=rows.length>0;
      const byId=new Map(items.map(item=>[String(item.id),item]));
      let previous, cursor=threadRows.firstChild;
      for(const [index,item] of rows.entries()){
        const friend=item.sender===peer;
        const timestamp=new Date(item.sent_at), prior=previous&&new Date(previous.sent_at);
        const date=Number.isFinite(+timestamp)&&(!prior||timestamp.toDateString()!==prior.toDateString());
        const gap=prior?+timestamp-Number(prior):Infinity;
        const grouped=!date&&gap>=0&&gap<=300000&&previous?.sender===item.sender&&!item.body?.startsWith("↪ [");
        const sendKey=!friend&&(item.key||item.client_id||sentKeys.get(item.id));
        const key=sendKey?'out:'+sendKey:'server:'+(item.id||index);
        const pause=!date&&gap>900000;
        const stamp=JSON.stringify([friend,date,pause,grouped,item.body,item.sent_at,item.state,item.optimistic,item.has_attachment,item.media_width,item.media_height,profile.display_name]);
        let record=bubbleNodes.get(key);
        if(!record||record.stamp!==stamp){
          const row=record?.row||document.createElement('li');
          row.dataset.sender=friend?'friend':'self';
          row.dataset.grouped=String(grouped);
          if(item.id)row.dataset.messageId=item.id;
          row.querySelector(':scope > .social-day')?.remove();
          if(date||pause){
            const label=date?timestamp.toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'})+' · ':'';
            const day=node('time',label+timeLabel(item.sent_at),row,{class:'social-day',datetime:item.sent_at});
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
          node('strong',friend?profile.display_name:'You',stack,{class:'vh'});
          const bubble=node('div',null,stack,{class:'social-message-bubble'});
          if(item.kind==='media'&&item.media)mountLocalMedia(bubble,item);
          if(plainBody(item.body)){
            node('p',plainBody(item.body),bubble);
            if(!media||!item.has_attachment&&!item.media)tools.size(bubble,item.body);
          }
          if(item.optimistic){
            row.dataset.state=item.state;
            tools.delivery(stack,item.state,()=>{
              const original=box.find(item.key);
              if(original&&box.pending(original)){
                if(localStatus.textContent===original.failureNote)localStatus.textContent='';
                renderThread({stickToBottom:atLatest()});void pump(original.kind);
              }
            });
          }else delete row.dataset.state;
          record={row,line,stamp,key,bubble,stack};
          if(!item.optimistic&&item.has_attachment===false&&!friend)dropMedia(sendKey||key);
          if(media&&!item.optimistic&&item.has_attachment===true)mountMedia(bubble,item,friend,record,sendKey||item.id);
          bubbleNodes.set(key,record);
        }
        if(item.body?.startsWith('↪ [')&&record.context!==items){
          const original=byId.get(item.body.match(/^↪ \[([^\]]+)\]/)?.[1]);
          if(!record.quoted||record.original!==original?.body){
            record.stack.querySelector('.chat-quote')?.remove();
            tools.quote(record.stack,item.body,byId);
            const quote=record.stack.querySelector('.chat-quote');
            if(quote)record.bubble.before(quote);
            record.quoted=true;record.original=original?.body;
          }
          record.context=items;
        }
        if(voiceView&&item.body==='Voice message'&&!item.optimistic)voiceRows.push({...item,host:record.bubble});
        const voiceAction=voiceView&&item.body==='Voice message'&&!item.optimistic?voiceView.action(item.id,!friend):null;
        itemElements.push({id:item.id,editable:!friend&&!item.optimistic&&!item.has_attachment,author:friend?profile.display_name:'You',body:item.body,row:record.row,trigger:record.bubble,sentAt:item.sent_at,media:voiceAction||record});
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
      tools.update(itemElements.filter(item=>item.id));
      voiceView?.observe(voiceRows);
      if(stickToBottom){scrollbox.scrollTop=scrollbox.scrollHeight;dismissLatest();}
    };
    async function mountBackground(){
      try{
        const owner=await query('profile');
        if(started.signal.aborted||!validCache()||owner?.relationship!=='self')return;
        void tools.identify(owner.id,peer,label=>{
          if(started.signal.aborted)return;
          title.querySelector('.social-thread-name').textContent=label;
          title.setAttribute('aria-label',label);
          tools.toggle.setAttribute('aria-label','Conversation details for '+label);
          tools.info.setName(label);
          input.placeholder='Message '+label;
        },new Map([[peer,profile.display_name]]));
        const skin=mountDmWallpaper(scrollbox,{ownerId:owner.id,peerId:peer,signal:started.signal});
        const hasWall=await skin.ready;
        if(started.signal.aborted||!validCache())return;
        const head=title.closest('.social-header-inner');
        const settings=node('details',null,head,{class:'social-wallpaper-settings'});
        const toggle=node('summary',null,settings,{'aria-label':'Chat background',title:'Chat background'});
        node('span',null,toggle,{'aria-hidden':'true'});
        // A landscape icon identifies the photo control independently of the text label.
        toggle.firstElementChild.innerHTML='<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="9" r="1.3"/><path d="m4 17 4-4 3 3 4-5 5 6"/></svg>';
        button('Chat background',tools.info.customize,()=>{
          tools.settings.closest('dialog').close();settings.open=true;toggle.focus();
        });
        const panel=node('section',null,settings,{class:'social-wallpaper-menu','aria-label':'Chat background options'});
        node('strong','Chat background',panel);
        node('p','Only you can see this photo, on this device.',panel);
        const wallpaperInput=node('input',null,panel,{type:'file',accept:'image/jpeg,image/png,image/webp,image/gif',hidden:''});
        const pick=button('Choose photo',panel,()=>{if(!window.EvercraftAttachmentSource?.(pick,wallpaperInput))wallpaperInput.click();});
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
        wallpaperInput.addEventListener('change',()=>{
          const photo=wallpaperInput.files?.[0];
          wallpaperInput.value='';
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
        getGrant:threadAvatar.track,
        fetchPhoto:(_peer,asset,options)=>privateAvatar(asset,'original',options),
        fetchUploaded:(_peer,asset,options)=>privateAvatar(asset,options.still?'still':'original',options),
      });
      node('span',name,title,{class:'social-thread-name'});
      showStatus(title,peer);
      const loadOlder=async()=>{
        const first=items[0];
        if (!first||!more||paging) return false;
        paging=true;
        older.disabled=true;
        try {
          const previous=await threadApi({before:first.sent_at,id:first.id});
          if (started.signal.aborted) return;
          const height=scrollbox.scrollHeight,y=scrollbox.scrollTop;
          items=[...previous.items,...items.filter(item=>!previous.items.some(row=>row.id===item.id))];
          more=previous.more&&items[0]?.id!==first.id;
          older.hidden=!more;
          renderThread();
          scrollbox.scrollTop=y+Math.max(0,scrollbox.scrollHeight-height);
          return more;
        } catch(error) { if (!started.signal.aborted)localStatus.textContent='Couldn’t load older messages. Try again.';throw error; }
        finally { paging=false; older.disabled=false; }
      };
      loadOlder.available=()=>more&&!paging;
      const addGroup=installedGroupDmReleased&&broker.groupAction?()=>{
        markMessagePanel('groups');
        void open('messages',{groups:true,create:true,initialPeer:peer,focus:true});
      }:null;
      tools=chatTools({onUncover:markVisibleRead,reload:()=>refresh({incoming:true}),forwarding,heading:title,name,scroll:scrollbox,signal:started.signal,reactionRequest:broker.action,older:loadOlder,addGroup});
      const identity=node('div',null,tools.settings,{class:'chat-identity'});
      selfAvatar(identity,'chat-owner');
      node('small','Direct message · You and '+name,identity);
      void mountBackground();
      localStatus = node('p', '', content, { role:'status',class:'social-thread-status' });
      older=button('Older messages',content,()=>void loadOlder().catch(()=>{}));
      const refreshButton=button('Refresh messages',content,()=>void receive());
      refreshButton.classList.add('social-quiet-action');
      tools.settings.append(refreshButton);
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
      input=node('textarea',null,form,{'aria-label':'Message',maxlength:2000,required:'',rows:1,placeholder:'Message '+name,autocapitalize:'sentences'});
      if(media)picker=mountDmMediaPicker(form,{allow:true,signal:started.signal,onChange:draft=>{
        input.required=!draft;syncSend();
      }});
      input.value=validCache()?messageDrafts.get(peer)||'':'';
      send=node('button',null,form,{type:'submit',class:'btn pri social-send-icon','aria-label':'Send'});
      const fitInput=tools.composer(input,form,send);
      if(voiceTransport){
        voiceView=mountVoiceConversation({enabled:true,kind:'direct',thread:peer,transport:voiceTransport,signal:started.signal,scroll:scrollbox,
          onDelivery:()=>refresh({stickToBottom:atLatest()}),onError:message=>{if(!started.signal.aborted)localStatus.textContent=message;}});
        voiceView?.composer(form,()=>!tools.encode('')&&!picker?.current());
      }
      syncSend();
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
        if(tools.encode(input.value).length>2000){localStatus.textContent='Shorten the reply before sending.';return;}
        if(!draft&&!input.value.trim())return;
        if(draft){queueAttachment(draft);return;}
        const optimistic=box.add(tools.encode(input.value));
        if(!optimistic){localStatus.textContent='Several messages are still sending. Wait a moment, or retry the one that failed.';return;}
        input.value='';tools.reset();syncSend();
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
      const row=box.addMedia(draft,tools.encode(input.value));
      if(!row){localStatus.textContent='Several messages are still sending. Wait a moment, or retry the one that failed.';return;}
      localPreview(row); // the sender's own copy shows at once; nothing is downloaded for it
      tools.reset();picker.clear();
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
      if(incoming&&JSON.stringify(next)===JSON.stringify(items)){
        void voiceView?.refresh();
        void tools.refreshReactions();
        markVisibleRead();
        return;
      }
      const follow=stickToBottom||atLatest();
      const oldY=scrollbox.scrollTop;
      // A tail-only append must not use a possibly reflowed viewport anchor:
      // the existing message geometry is unchanged. Keep the exact pixel
      // position even when an incoming wake-up lands in the same frame as a
      // touch scroll. Anchor compensation is only for changed history.
      const appendOnly=next.length>=items.length&&items.every((row,index)=>{
        const updated=next[index];
        return ['id','sender','body','sent_at','has_attachment','media_width','media_height'].every(field=>row[field]===updated[field]);
      });
      const viewportTop=scrollbox.getBoundingClientRect().top;
      const anchor=!follow&&!appendOnly&&[...timeline.querySelectorAll('[data-message-id]')]
        .find(row=>row.getBoundingClientRect().bottom>viewportTop);
      const top=anchor&&anchor.getBoundingClientRect().top;
      const previous=new Set(items.map(row=>row.id));
      // A newly resolved historical attachment is not an incoming message.
      // Compare server order, since timestamps can be identical.
      let additions=0;
      if(incoming){
        for(let i=next.length-1;i>=0&&!previous.has(next[i].id);i--){
          if(next[i].sender===peer)additions++;
        }
      }
      if(additions)tools.incoming();
      items=next;
      renderThread({stickToBottom:follow,animateNew:incoming&&follow});
      if(!follow){
        if(additions){unseen+=additions;latest.textContent=unseen+(unseen===1?' new message ↓':' new messages ↓');latest.hidden=false;}
        scrollbox.scrollTop=anchor?.isConnected?scrollbox.scrollTop+anchor.getBoundingClientRect().top-top:oldY;
      }
      markVisibleRead();
    }
    // Delivery. Two lanes (text, media), each strictly in order, running side by side: a long upload never holds back
    // text. A row stays "Sending" (quiet) through dropped connections and retries with the SAME idempotency key, so
    // the server returns the original message instead of a duplicate; only a real failure shows Retry.
    const pumps={text:false,media:false};
    const untilOnline=()=>waitForRetry(started.signal,5000,true);
    const pause=(ms,reconnect)=>waitForRetry(started.signal,ms,reconnect);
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
            renderThread({stickToBottom:atLatest()});
            void afterAck();
            return true;
          }catch(error){
            if(started.signal.aborted)return false;
            // The text endpoint can conceal a lost friendship behind a 404.
            // An unavailable media endpoint alone does not revoke the thread.
            if(error.status===404&&row.kind!=='media'){
              closeRestricted();
              return false;
            }
            if(error.status===401||(error.status===403&&row.kind!=='media')){
              messageMemory.clear();
              if(validCache())messageDrafts.delete(peer);
              box.failed(row);box.clear();items=[];
              void open('messages',peer);
              return false;
            }
            const transient=error.status===undefined||[429,502,503,504].includes(error.status)||error.name==='TypeError';
            if(transient&&++row.attempts<=6){
              await pause(error.status===429?15000:Math.min(15000,1000*2**(row.attempts-1)),error.status!==429);
              continue;
            }
            box.failed(row);
            if(row.kind==='media'&&error.message&&error.status!==undefined&&error.status!==503)localStatus.textContent=row.failureNote=error.message;
            renderThread({stickToBottom:atLatest()});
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
          try{await refresh();refreshAfterAck=false;localStatus.textContent=localStatus.textContent==='Sent. Refresh to update the thread.'?'':localStatus.textContent;}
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
      status.textContent='';
      profile=cached.profile;items=cached.thread.items;more=cached.thread.more;
      mount();older.hidden=!more;
      renderThread({stickToBottom:true});
      const position=readingPositions.get(peer);
      const row=position&&[...timeline.querySelectorAll('[data-message-id]')].find(el=>el.dataset.messageId===position.id);
      if(row)scrollbox.scrollTop+=row.getBoundingClientRect().top-scrollbox.getBoundingClientRect().top-position.offset;
    }
    try {
      const [freshProfile,thread]=await Promise.all([(coverage.peerProfile?query('profile',{peer}):query('friends').then(people=>people.find(person=>person.id===peer))),threadApi()]);
      started.signal.throwIfAborted();
      if(freshProfile?.relationship!=='friend')return closeRestricted();
      const unchanged=cached&&!mutationVersion&&freshProfile.display_name===profile.display_name&&
        JSON.stringify(thread.items)===JSON.stringify(items);
      profile=freshProfile;
      if (mutationVersion===0) { items=thread.items;more=thread.more; }
      mount();
      if(validCache()&&mutationVersion===0)messageMemory.put(auth,peer,{profile,thread});
      older.hidden=!more;
      if(!unchanged)renderThread({stickToBottom:!cached||refreshAfterAck});
      voiceView?.authorize();
      markVisibleRead();
      void avatar?.refresh();
      scheduleRefresh();
      goLive();
    } catch(error) {
      if(started.signal.aborted)return;
      avatar?.clear();
      if(cached&&accessDenied(error))return closeRestricted();
      if (!cached||!validCache()){
        if(accessDenied(error))forgetThread();
        else if(validCache()){messageMemory.drop(auth,peer);box.clear();}
        if(cached){tools.dispose();title.textContent='Conversation';}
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
  let activity, activityStamp=0, activityRead, activityWrite, avatarScope, avatarRows;
  const currentSession = () => {
    const snap=accountSnapshot();
    return snap?.state==='signed-in' && Number.isSafeInteger(snap.generation) ? snap.generation : null;
  };
  const showBadge = unread => window.dispatchEvent(new CustomEvent('evercraft:social-notifications-changed',{detail:{unread}}));
  const noteActivity = message => {
    const status=area()?.querySelector('[role=status]');
    if(status){status.hidden=!message;status.textContent=message||'';}
  };
  function endInboxAvatars(){
    avatarRows?.clear();avatarScope?.controller.abort();avatarScope=avatarRows=undefined;
  }
  new MutationObserver(()=>{if(avatarScope&&!avatarScope.sheet.isConnected)endInboxAvatars();})
    .observe(document.body,{childList:true});
  function clearActivity() {
    endInboxAvatars();
    activityRead?.abort();activityWrite?.abort();
    activityRead=activityWrite=undefined;
    activity=undefined;activityStamp=0;
    renderActivity();
  }
  const alertIconPaths={
    friend_request:"M15 20H3v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2M9 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6m10-4v8m-4-4h8",
    friend_accepted:"M15 20H3v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2M9 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6m7 0 2 2 4-5",
    message:"M20 11.5a7.5 7.5 0 0 1-7.5 7.5H4l1.7-4.1A7.5 7.5 0 1 1 20 11.5Z",
    release:"M12 3 3 8l9 5 9-5-9-5ZM3 12l9 5 9-5M3 16l9 5 9-5"
  };
  function alertIcon(parent,kind){
    const icon=node('span',null,parent,{class:'notify-row-icon','aria-hidden':'true'});
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('fill','none');
    svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.65');svg.setAttribute('stroke-linecap','round');
    const path=document.createElementNS(svg.namespaceURI,'path');
    path.setAttribute('d',alertIconPaths[kind]||alertIconPaths.message);svg.append(path);icon.append(svg);
  }
  function groupedActivity(rows){
    const result=new Map();
    for(const alert of [...rows].sort((a,b)=>(Date.parse(b.visible_at)||0)-(Date.parse(a.visible_at)||0))){
      const actor=alert.actor_id;
      const groupKey=alert.kind==='message'&&alert.actionable===true&&typeof actor==='string'&&contactId.test(actor)
        ? 'dm:'+actor : alert.kind+':'+alert.subject_id;
      if(!result.has(groupKey))result.set(groupKey,{key:groupKey,alerts:[]});
      const group=result.get(groupKey);
      if(!group.alerts.some(row=>row.subject_id===alert.subject_id))group.alerts.push(alert);
    }
    return [...result.values()];
  }
  function renderActivity() {
    const generation=currentSession();
    const rows=bell() && generation!==null && activity?.generation===generation ? activity.rows : [];
    const sheet=area()?.closest('.notification-sheet');
    if(sheet){
      if(avatarScope&&(avatarScope.sheet!==sheet||avatarScope.generation!==generation))endInboxAvatars();
      if(!avatarScope&&listAvatarServices&&generation!==null){
        const controller=new AbortController();
        avatarScope={sheet,generation,controller};
        avatarRows=bindListAvatars({root:sheet,enabled:true,signal:controller.signal,...listAvatarServices});
      }
      const rendered=groupedActivity(rows).map(group=>{
        const alert=group.alerts[0],peer=alert.actor_id;
        const unread=group.alerts.filter(row=>!row.read_at);
        const when=Date.parse(alert.visible_at),sender=activity?.friends?.get(peer);
        const known=alert.actionable===true&&sender&&['message','friend_accepted'].includes(alert.kind);
        const item=node('li',null,document.createDocumentFragment(),{class:'notify-row'+(unread.length?' unread':''),
          'data-note-key':'social:'+group.key,'data-note-date':Number.isFinite(when)?String(when):'0'});
        const action=button('',item,()=>void chooseActivity(alert,generation,group.alerts));
        action.disabled=Boolean(activityWrite);
        if(known)friendAvatar(action,peer,sender.display_name,'notify-row-icon notify-sender');
        else alertIcon(action,alert.kind);
        const copy=node('span',null,action,{class:'notify-row-copy'});
        const heading=alert.kind==='message'?(sender?.display_name||alert.title||'New message'):
          alert.kind==='friend_request'?'New friend request':alertNames[alert.kind]||'Social activity';
        node('b',heading,copy);
        const total=activity?.messageCounts?.get(peer);
        if(alert.kind==='message'&&Number.isSafeInteger(total)&&total>0)
          node('small',total+' unread '+(total===1?'message':'messages'),copy);
        else if(alert.kind==='message'&&unread.length>1&&total===undefined)
          node('small',unread.length+' unread notifications',copy);
        else if(alert.kind==='message'&&alert.actionable)node('small',activity?.friends&&!sender?'Conversation unavailable':'Open conversation',copy);
        else if(alert.kind==='friend_request')node('small',alert.title||'Open incoming requests',copy);
        else if(alert.title&&heading!==alert.title)node('small',alert.title,copy);
        const meta=node('span',null,action,{class:'notify-row-meta'});
        node('time',null,meta);
        node('span','Unread',meta,{class:'notify-unread-label'+(unread.length?'':' is-read')});
        return item;
      });
      window.dispatchEvent(new CustomEvent('evercraft:notification-rows',{detail:{sheet,rows:rendered}}));
    }else if(avatarScope)endInboxAvatars();
    void updateBadge(rows,generation);
  }
  let badgeRevision=0,badgeTimer;
  async function updateBadge(rows,generation){
    const revision=++badgeRevision;
    clearTimeout(badgeTimer);
    const unread=rows.filter(a=>!a.read_at);
    if(!unread.length)return showBadge(false);
    if(unread.some(a=>a.kind!=='message'||!contactId.test(a.actor_id)))return showBadge(true);
    try{
      const profile=overview.get('profile');
      const owner=await (profile?.generation===generation?profile.promise:readOverview('profile'));
      if(owner?.relationship!=='self'||!owner.id)throw Error();
      const keys=await Promise.all([...new Set(unread.map(a=>a.actor_id))].map(id=>chatKey(owner.id,false,id)));
      if(revision!==badgeRevision||currentSession()!==generation)return;
      const muted=keys.map(k=>alertSettings(k+':alerts',localStorage).until);
      showBadge(muted.includes(0));
      const expires=Math.min(...muted.filter(time=>time>0));
      if(Number.isFinite(expires))badgeTimer=setTimeout(refreshBadge,Math.min(86400000,Math.max(1,expires-Date.now()+1)));
    }catch{if(revision===badgeRevision&&currentSession()===generation)showBadge(true);}
  }
  // A local mute does not change inbox contents or read status.
  function refreshBadge(){
    const generation=currentSession();
    const rows=bell()&&generation!==null&&activity?.generation===generation?activity.rows:[];
    void updateBadge(rows,generation);
  }
  window.addEventListener('evercraft:chat-alert-change',refreshBadge);
  window.addEventListener('storage',event=>{if(event.key===null||event.key.endsWith(':alerts'))refreshBadge();});
  async function enrichActivity(generation){
    const state=activity, sheet=area()?.closest('.notification-sheet');
    if(!state||state.generation!==generation||!area()||state.enriching)return;
    state.enriching=true;
    const safe=(view)=>api('/api/home-screen/social?'+new URLSearchParams({view}),null,avatarScope?.controller.signal).then(({data})=>data).catch(()=>null);
    const [friends,threads]=await Promise.all([safe('friends'),safe('messages')]);
    if(state!==activity||currentSession()!==generation||!sheet?.isConnected||area()?.closest('.notification-sheet')!==sheet)return;
    state.friends=new Map((Array.isArray(friends)?friends:[]).filter(row=>row.relationship==='friend').map(row=>[row.id,row]));
    state.messageCounts=new Map((Array.isArray(threads)?threads:[]).filter(row=>
      Number.isSafeInteger(row.unread_messages)&&row.unread_messages>=0).map(row=>[row.peer,row.unread_messages]));
    renderActivity();
    avatarRows?.revalidate();
  }
  async function refreshActivity(force=false) {
    const generation=currentSession();
    if (!bell() || generation===null) { clearActivity(); noteActivity(''); return; }
    if (activityRead || activityWrite) { if (force) renderActivity(); return; }
    if (!force && activity?.generation===generation && Date.now()-activityStamp < 20000) { renderActivity(); return; }
    const check = activityRead = new AbortController();
    try {
      const {data}=await api('/api/home-screen/social?view=inbox',null,check.signal);
      if(check.signal.aborted || currentSession()!==generation) return;
      activity = {generation,rows:Array.isArray(data)?data.slice(0,30):[]}; activityStamp=Date.now();
      noteActivity('');
      renderActivity();
      if(area())void enrichActivity(generation);
    } catch(error) {
      if(check.signal.aborted || currentSession()!==generation) return;
      activity=undefined;
      renderActivity();
      noteActivity(error?.status===401 || error?.status===403 ? '' : 'Social alerts couldn’t load. Other notifications are still available.');
    } finally { if(activityRead===check)activityRead=undefined; }
  }
  async function chooseActivity(alert,generation,related=[alert]) {
    if (activityWrite || currentSession()!==generation || !bell()) return;
    const sheet=area()?.closest('.notification-sheet');
    if(!sheet) return;
    // Never let an older read complete over a successful acknowledgement.
    activityRead?.abort();activityRead=undefined;
    const control=activityWrite=new AbortController();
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
      const readable=(destination&&alert.kind==='message'?related:[alert]).filter(row=>!row.read_at&&
        typeof row.subject_id==='string'&&contactId.test(row.subject_id));
      for(let start=0;start<readable.length;start+=3){
        const results=await Promise.allSettled(readable.slice(start,start+3).map(async row=>{
          await api('/api/home-screen/social',{operation:'read-inbox',kind:row.kind,subject:row.subject_id},control.signal);
          if(control.signal.aborted || currentSession()!==generation) return;
          row.read_at=new Date().toISOString();
        }));
        if(control.signal.aborted||currentSession()!==generation)return;
        const failure=results.find(result=>result.status==='rejected');
        if(failure&&!destination)throw failure.reason;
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
    // Never let an older read complete over a successful acknowledgement.
    activityRead?.abort();activityRead=undefined;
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
    const initialAccount=accountSnapshot();
    surfaceGeneration=initialAccount?.state==='signed-in'?initialAccount.generation:null;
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
    requestSettingsButton.hidden=friendPanel!=='requests';
    title.textContent = friendPanel==='request-settings' ? 'Friend Request Settings'
      : friendPanel==='add' ? 'Add a friend' : friendPanel==='requests' ? 'Friend Requests'
      : messagePanel==='picker' ? 'New message' : messagePanel==='groups' ? 'Group chats' : messagePanel==='thread' ? 'Conversation' : view==='profile' ? 'Profile' : 'Social';
    exitButton.setAttribute('aria-label',friendPanel==='request-settings' ? 'Back to Friend Requests' : friendPanel ? 'Back to Friends' : view==='profile'&&currentProfileTrail() ? (profileTrail.panel==='requests'?'Back to Friend Requests':'Back to Friends') : messagePanel&&history.state?.[profilePanelMarker]&&currentProfileTrail() ? 'Back to Profile' : messagePanel ? 'Back to Messages' : 'Back to Evercraft');
    const returning=dialog.dataset.messagePanel==='thread'&&view==='messages'&&!messagePanel;
    dialog.dataset.view = view;
    dialog.dataset.friendPanel = friendPanel || '';
    dialog.dataset.messagePanel = messagePanel || '';
    dialog.dataset.thread = String(messagePanel==='thread');
    nav.hidden = Boolean(friendPanel || messagePanel) || view === 'profile';
    for (const item of nav.querySelectorAll('button')) item.setAttribute('aria-current', String(item.dataset.view === view));
    content.replaceChildren();
    // Animate the mounted inbox, never the empty loading placeholder.
    if(returning&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
      const observer=new MutationObserver(()=>{
        if(!content.querySelector('.social-conversations'))return;
        observer.disconnect();
        // Keep the restored button inside the scrollport throughout the transition.
        // A translate on its ancestor clips a focused row and triggers UA scrolling.
        const arrival=content.animate([{opacity:.55},{opacity:1}],
          {duration:165,easing:'cubic-bezier(.2,.8,.2,1)'});
        started.signal.addEventListener('abort',()=>arrival.cancel(),{once:true});
      });
      observer.observe(content,{childList:true});
      started.signal.addEventListener('abort',()=>observer.disconnect(),{once:true});
    }
    if(listAvatarServices){
      // Group details are a sibling dialog. Share a single grant and lifetime
      // for a friend's roster, message and member-list slots.
      const rows=bindListAvatars({root:messagePanel==='groups'?dialog:content,enabled:true,signal:started.signal,...listAvatarServices});
      // Foreground revalidation of visible rows: on return to the app and on a slow timer while visible.
      // Only the small no-store grant is re-read; a 404 (stopped sharing, unfriended) erases the picture at once.
      if(rows){
        document.addEventListener('visibilitychange',()=>{if(!document.hidden)rows.revalidate();},{signal:started.signal});
        const timer=setInterval(()=>rows.revalidate(),60000);
        started.signal.addEventListener('abort',()=>clearInterval(timer),{once:true});
      }
    }
    if (!dialog.open) { dialog.showModal(); title.focus({ preventScroll: true }); }
    else if(detail?.focus || messagePanel==='thread')title.focus({preventScroll:true});
    syncViewport();
    scrollbox.scrollTop = 0;
    content.setAttribute('aria-busy', 'true');
    status.textContent='';
    const loading=setTimeout(()=>{
      if(!started.signal.aborted&&!content.children.length)status.textContent='Loading '+views.get(view)+'…';
    },180);
    try {
      const current=accountSnapshot();
      const session=current?.state==='signed-in' ? current :
        (await window.EvercraftAccount?.getStatus?.({force:current?.state!=='checking'}))??current;
      started.signal.throwIfAborted();
      if(session?.state==='signed-out')throw Object.assign(Error('No verified account session'),{status:401});
      if(session?.state!=='signed-in')
        throw Object.assign(Error('Account check unavailable'),{status:503,accountCheck:true});
      surfaceGeneration=session.generation;
      if(starting){warmOverview();warmFriendInvite();}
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
      clearTimeout(loading);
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
    if(!dialog.open){originFocus=entry;returnToDrawer=Boolean(entry.closest('.drawer'));}
    void open(view);
  }, true);
  function restoreFocus(reopenDrawer) {
    const target=originFocus;
    originFocus=null;
    requestAnimationFrame(()=>{
      const menu=document.querySelector('[data-a=drawer]');
      if(reopenDrawer&&!document.querySelector('.drawer'))menu?.click();
      const restored=reopenDrawer?document.querySelector('.drawer [data-staging-social]'):null;
      (restored || (target?.isConnected ? target : menu || document.querySelector('a[href="#/home"]')))?.focus({preventScroll:true});
    });
  }
  const closeSocial = () => { if(dialog.open)dialog.close(); };
  function slideOutSocial() {
    if(exitMotion)return;
    if(matchMedia('(prefers-reduced-motion: reduce)').matches){closeSocial();return;}
    dialog.dataset.socialExitMotion='';
    const motion=dialog.animate([{transform:'translateX(0)'},{transform:'translateX(100%)'}],
      {duration:185,easing:'cubic-bezier(.25,.75,.35,1)',fill:'forwards'});
    exitMotion=motion;
    motion.finished.then(()=>{
      if(exitMotion===motion)closeSocial();
    }).catch(()=>{});
  }
  function exitCurrent(){
    if(currentView==='profile'&&profileDeckNavigation?.back())return;
    if(currentView==='profile'&&currentProfileTrail()){
      if(history.state?.[profilePanelMarker])history.back();
      else returnToProfileList();
    }else if(currentView==='friends' && panelFor(currentDetail)){
      forgetInvite();
      if(history.state?.[friendPanelMarker])history.back();
      else void open('friends',null);
    }else if(currentView==='messages' && currentDetail){
      if(history.state?.[messagePanelMarker])history.back();
      else {title.focus({preventScroll:true});void open('messages');}
    }else slideOutSocial();
  }
  exitButton.addEventListener('click',exitCurrent);
  const startsOnControl=target=>target.closest('input,textarea,[contenteditable],button,a,select,[data-actions]');
  const finishEdgeGesture=start=> {
    const dx=start.lastX-start.x,dy=start.lastY-start.y;
    if(dx<72||Math.abs(dy)>dx*.45)return false;
    edgeTouch=null;
    exitCurrent();
    return true;
  };
  let edgePointer=null;
  dialog.addEventListener('pointerdown',event=>{
    edgePointer=event.pointerType==='touch'&&event.isPrimary&&event.clientX<=24&&!startsOnControl(event.target)?
      {id:event.pointerId,x:event.clientX,y:event.clientY,lastX:event.clientX,lastY:event.clientY}:null;
  },{passive:true});
  dialog.addEventListener('pointermove',event=>{
    if(edgePointer?.id===event.pointerId){edgePointer.lastX=event.clientX;edgePointer.lastY=event.clientY;}
  },{passive:true});
  dialog.addEventListener('pointercancel',event=>{if(edgePointer?.id===event.pointerId)edgePointer=null},{passive:true});
  dialog.addEventListener('pointerup',event=>{
    if(edgePointer?.id!==event.pointerId||!dialog.open)return;
    edgePointer.lastX=event.clientX;edgePointer.lastY=event.clientY;
    const start=edgePointer;
    edgePointer=null;
    finishEdgeGesture(start);
  },{passive:true});
  let edgeTouch=null;
  dialog.addEventListener('touchstart',event=>{
    const touch=event.touches[0];
    edgeTouch=event.touches.length===1&&touch.clientX<=24&&
      !startsOnControl(event.target)?
      {id:touch.identifier,x:touch.clientX,y:touch.clientY}:null;
  },{passive:true});
  dialog.addEventListener('touchmove',event=>{
    if(!edgeTouch||event.touches.length!==1)return;
    const touch=Array.from(event.touches).find(touch=>touch.identifier===edgeTouch.id);
    if(touch){edgeTouch.lastX=touch.clientX;edgeTouch.lastY=touch.clientY;}
  },{passive:true});
  dialog.addEventListener('touchcancel',()=>{edgeTouch=null},{passive:true});
  dialog.addEventListener('touchend',event=>{
    const start=edgeTouch;
    edgeTouch=null;
    if(!start||event.touches.length||!dialog.open)return;
    const touch=Array.from(event.changedTouches).find(touch=>touch.identifier===start.id);
    const endX=touch?.clientX??start.lastX??start.x;
    const endY=touch?.clientY??start.lastY??start.y;
    start.lastX=endX;start.lastY=endY;
    if(!finishEdgeGesture(start))return;
    if(event.cancelable)event.preventDefault();
  },{passive:false});
  dialog.addEventListener('cancel',event=>{event.preventDefault();exitCurrent();});
  dialog.addEventListener('close', () => {
    exitMotion?.cancel();
    exitMotion=null;
    delete dialog.dataset.socialExitMotion;
    surfaceGeneration=null;request?.abort();
    content.replaceChildren();
    conversationFilter=''; conversationScroll=0; conversationAnchor=null; restoreConversationFocus=false;
    friendReturn=null; profileTrail=null;
    forgetInvite();
    const back = priorHash || '#/home';
    const reopenDrawer=returnToDrawer;
    returnToDrawer=false;
    const marked = history.state?.[entryMarker];
    const moveBack = !preserveRouteOnClose && marked && lastEntry && location.hash.startsWith('#/account-');
    if (moveBack) {
      // A browser Back also returns to the existing entry, rather than a
      // replacement or another copy of the Home page.
      window.addEventListener('popstate',()=>restoreFocus(reopenDrawer&&location.hash===back),{once:true});
      if(history.state?.[friendPanelMarker] || history.state?.[messagePanelMarker])history.go(-2);
      else history.back();
    } else {
      if(!preserveRouteOnClose && location.hash.startsWith('#/account-')){
        const rest={...history.state};delete rest[entryMarker];delete rest[friendPanelMarker];delete rest[messagePanelMarker];delete rest[profilePanelMarker];history.replaceState(rest,'',safeRoute(back));
      }
      restoreFocus(reopenDrawer&&location.hash===back);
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
    } else if(view==='profile'&&history.state?.[profilePanelMarker]){
      if(dialog.open&&currentProfileTrail()){
        if(currentView!=='profile')void open('profile',profileTrail.peer);
      }else{
        // History from another account or a reloaded document cannot reopen a peer.
        const next={...history.state};delete next[profilePanelMarker];delete next[messagePanelMarker];
        history.replaceState(next,'',hash('friends'));
        void open('friends');
      }
    } else if(view==='friends'&&dialog.open&&currentView==='profile'&&currentProfileTrail()){
      returnToProfileList();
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
      const recorded = view==='friends' && ['add','requests','request-settings'].includes(history.state?.[friendPanelMarker]) ? history.state[friendPanelMarker] : null;
      if(dialog.open&&view==='friends'&&currentView==='friends'&&panelFor(currentDetail)==='request-settings'&&recorded!=='request-settings')
        void open('friends',{panel:'requests',requestTab:currentDetail.returnTab,focus:true,focusGear:true});
      else if(!dialog.open||view!==currentView)void open(view,recorded ? {panel:recorded,focus:true} : undefined);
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
  // The manifest launches at Home. Only the current URL can request Social;
  // an already-open document retains its own dialog when the OS resumes it.
  window.addEventListener('pageshow',followBrowserRoute);
})();
