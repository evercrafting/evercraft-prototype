import { pagesClient } from '../pages-client.mjs';
import { installedSocialTransport, existingCoverage, targetCoverage } from './installed-transport.mjs';
(() => {
  const appURL = 'https://evercrafting.github.io/evercraft-prototype/';
  if (location.origin !== 'https://evercrafting.github.io' || location.pathname !== '/evercraft-prototype/') return;
  const broker = pagesClient({browser:window,appURL,brokerURL:'https://evercraft-owner-social.evercraft-app.workers.dev',authorizationURL:'https://evercraft-owner-social.evercraft-app.workers.dev',authorizationPath:'/auth/pages-social'});
  const {api, login, logout, coverage} = installedSocialTransport({client:broker,coverage:targetCoverage});
  const views = new Map([['profile', 'Profile'], ['friends', 'Friends'], ['messages', 'Messages'], ['inbox', 'Inbox']]);
  const resumeKey = 'evercraft:installed-pilot:v1:resume';
  const dialog = document.createElement('dialog');
  dialog.id = 'staging-friends';
  dialog.setAttribute('aria-labelledby', 'staging-friends-title');
  dialog.innerHTML = '<header><h2 id="staging-friends-title">Friends</h2><form method="dialog"><button class="btn">Close</button></form></header><nav aria-label="Social sections"></nav><p role="status"></p><div class="account-body"></div>';
  document.body.append(dialog);
  const title = dialog.querySelector('h2');
  const nav = dialog.querySelector('nav');
  const status = dialog.querySelector('[role=status]');
  const content = dialog.querySelector('.account-body');
  let request, currentView, priorHash, writeBusy = false;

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
  function hash(view) { return '#/account-' + view; }
  async function query(view, params = {}) {
    const signal = request?.signal;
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
      button(labels[action], parent, () => {
        if (action === 'remove' && !window.confirm('Remove this friend?')) return;
        void write({ operation: 'friend', action, peer: person.id, code: options.code }, () => open(currentView));
      });
    }
  }
  async function showProfile(peer) {
    const profile = peer && !coverage.peerProfile
      ? ((await query('friends')).find(person => person.id === peer) || null)
      : await query('profile', peer ? { peer } : {});
    if (!profile) { node('p', 'This profile isn’t available.', content); return; }
    const card = node('section', null, content);
    node('h3', profile.display_name, card);
    if (profile.handle) node('p', '@' + profile.handle, card);
    if (profile.bio) node('p', profile.bio, card);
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
  async function showFriends() {
    const [people, code] = await Promise.all([query('friends'), coverage.friendCode ? query('own-code') : null]);
    const add = node('details', null, content);
    node('summary', 'Add a friend', add);
    if (code) node('p', 'Your friend code: ' + code, add);
    if (coverage.friendLookup) {
    const form = node('form', null, add);
    const lookup = field(form, 'Friend code or @username', { maxlength: 26, required: '', autocapitalize: 'none' });
    node('button', 'Find', form, { type: 'submit', class: 'btn' });
    const match = node('div', null, add);
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const started = request;
      match.replaceChildren(node('p', 'Looking…', match));
      const value = lookup.value.trim();
      try {
        const person = await query('find', { q: value });
        if (request !== started || started.signal.aborted || value !== lookup.value.trim()) return;
        match.replaceChildren();
        node('p', person?.display_name || 'No matching profile.', match);
        if (person) renderActions(person, match, { code: /^[A-F0-9 -]{12,26}$/i.test(value) ? value : undefined });
      } catch { if (request === started && !started.signal.aborted) match.replaceChildren(node('p', 'Enter a valid code or username.', match)); }
    });
    } else {
      node('p', 'Friend lookup and codes are not available in this private build.', add);
    }
    for (const [state, heading, empty] of [['incoming', 'Incoming requests', 'No incoming requests.'], ['friend', 'Your friends', 'No friends yet.'], ['outgoing', 'Sent requests', 'No pending sent requests.']]) {
      node('h3', heading, content);
      list((people || []).filter(person => person.relationship === state), content, (person, row) => {
        button(person.display_name, row, () => void open('profile', person.id));
        renderActions(person, row);
      }, empty);
    }
  }
  async function showMessages(peer) {
    if (!peer) {
      const rows = await query('messages');
      list(rows, content, (thread, row) => {
        button(thread.display_name, row, () => void open('messages', thread.peer));
        if (thread.unread_messages > 0) node('span', ' • ' + thread.unread_messages + ' unread', row);
      }, 'Add a friend to start a conversation.');
      return;
    }
    const started = request;
    const [profile, thread] = await Promise.all([(coverage.peerProfile ? query('profile', { peer }) : query('friends').then(people => people.find(person => person.id === peer))), api('/api/home-screen/social?' + new URLSearchParams({ view: 'thread', peer }), null, started.signal)]);
    started.signal.throwIfAborted();
    if (profile?.relationship !== 'friend') { node('p', 'This conversation isn’t available.', content); return; }
    button('All messages', content, () => void open('messages'));
    node('h3', profile.display_name, content);
    const history = node('section', null, content, { 'aria-label': 'Message history' });
    const render = (item, row) => { node('strong', item.sender === peer ? profile.display_name : 'You', row); node('p', item.body, row); };
    const renderThread = items => { history.replaceChildren(); list(items, history, render, 'Start the conversation.'); };
    let items = thread.items, more = thread.more;
    const older = button('Older messages', content, async () => {
      const first = items[0], started = request;
      if (!first || !more) return;
      older.disabled = true;
      try {
        const previous = await api('/api/home-screen/social?' + new URLSearchParams({ view: 'thread', peer, before: first.sent_at, id: first.id }), null, started.signal);
        if (request !== started || started.signal.aborted) return;
        items = [...previous.items, ...items];
        more = previous.more;
        older.hidden = !more;
        renderThread(items);
      } catch { if (request === started && !started.signal.aborted) status.textContent = 'Couldn’t load older messages.'; }
      finally { older.disabled = false; }
    });
    older.hidden = !more;
    renderThread(items);
    const unread = items.filter(item => item.sender === peer && !item.read_at).map(item => item.id);
    if (unread.length) void api('/api/home-screen/social?view=thread', { operation: 'read', peer, ids: unread }, started.signal).catch(() => {});
    const form = node('form', null, content);
    const input = field(form, 'Message', { maxlength: 2000, required: '', rows: 2 }, null, 'textarea');
    const send = node('button', 'Send', form, { type: 'submit', class: 'btn pri' });
    let lastBody, client;
    form.addEventListener('submit', event => {
      event.preventDefault();
      const body = input.value.trim();
      if (!body || send.disabled) return;
      if (lastBody !== body) { client = crypto.randomUUID(); lastBody = body; }
      send.disabled = true;
      void write({ operation: 'send', peer, body, id: client }, () => open('messages', peer), '/api/home-screen/social?view=thread').finally(() => { send.disabled = false; });
    });
  }
  async function showInbox(offset) {
    const start = Number(offset) || 0;
    const events = await query('inbox', { offset: start });
    if (events?.length) button('Mark all read', content, () => void write({ operation: 'read-inbox' }, () => open('inbox', start)));
    list(events?.slice(0, 30), content, (event, row) => {
      const kind = { friend_request: 'Friend request', friend_accepted: 'Friend accepted', message: 'Message', release: 'Release reminder' }[event.kind];
      button((event.read_at ? '' : 'Unread: ') + (kind || 'Notification'), row, () => void write(
        { operation: 'read-inbox', kind: event.kind, subject: event.subject_id },
        () => event.kind === 'message' && event.actionable && event.actor_id ? open('messages', event.actor_id)
          : event.kind.startsWith('friend_') ? open('friends') : open('inbox', start)));
      node('span', event.title, row);
    }, 'You’re all caught up.');
    if (start > 0) button('Newer', content, () => void open('inbox', start - 30));
    if (events?.length > 30 && start < 3000) button('Older', content, () => void open('inbox', start + 30));
  }
  async function open(view, detail) {
    if (!views.has(view)) return;
    request?.abort();
    const started = new AbortController();
    request = started;
    currentView = view;
    if (!dialog.open && !location.hash.startsWith('#/account-')) priorHash = location.hash;
    const failed = location.hash === hash(view) + '/sign-in-failed';
    try { localStorage.setItem(resumeKey, view); } catch {}
    history.replaceState(history.state, '', failed ? hash(view) + '/sign-in-failed' : hash(view));
    title.textContent = views.get(view);
    for (const item of nav.querySelectorAll('button')) item.setAttribute('aria-current', String(item.dataset.view === view));
    content.replaceChildren();
    if (!dialog.open) dialog.showModal();
    status.textContent = 'Loading ' + views.get(view) + '…';
    try {
      await ({ profile: showProfile, friends: showFriends, messages: showMessages, inbox: showInbox }[view])(detail);
      if (!started.signal.aborted) {
        status.textContent = '';
        const signOut = button('Sign out of Social', content, async () => {
          signOut.disabled = true;
          try { await logout(); if (!started.signal.aborted) await open(view, detail); }
          catch { if (!started.signal.aborted) { await open(view, detail); status.textContent = 'Signed out on this device; server sign-out could not be confirmed.'; } }
        });
      }
    } catch (error) {
      if (started.signal.aborted) return;
      content.replaceChildren();
      if (error.status === 401) {
        status.textContent = failed ? 'Google sign-in didn’t finish. Please try again.' : 'Sign in to use ' + views.get(view).toLowerCase() + '.';
        const signIn = button('Continue with Google', content, async () => {
          signIn.disabled = true;
          try { await login(view); }
          catch { if (!started.signal.aborted) status.textContent = 'Google sign-in could not start. Try again.'; }
          finally { signIn.disabled = false; }
        });
      } else {
        status.textContent = 'Couldn’t load this screen.';
        button('Try again', content, () => void open(view, detail));
      }
    }
  }
  for (const [view, label] of views) button(label, nav, () => void open(view)).dataset.view = view;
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
    history.replaceState(history.state, '', priorHash || '#/home');
  });
  window.addEventListener('pageshow', () => {
    let view = /^#\/account-([a-z]+)(?:\/sign-in-failed)?$/.exec(location.hash)?.[1];
    if (!view && location.hash === '#/home') {
      try { view = localStorage.getItem(resumeKey); } catch {}
    }
    if (views.has(view)) void open(view);
  });
})();
