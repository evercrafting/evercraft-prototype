import {createPresenceSource} from './presence-source.mjs';

// One foreground lease per mounted account. Visibility, connectivity, and
// route changes can discard a response while a request is still in flight.
export function mountPresenceLifecycle({client, session, document, window, now = Date.now}) {
  if (typeof client?.action !== 'function' || session.signal.aborted) return null;
  let admitted = false;
  let timer;
  let refreshTimer;
  let generation = 0;
  let running = false;
  const visible = () => !session.signal.aborted && session.isCurrent() &&
    !document.hidden && window.navigator.onLine !== false;
  const guardedClient = {
    async action(action, params) {
      if (!admitted || !visible()) return null;
      const current = generation;
      const result = await client.action(action, params);
      return current === generation && admitted && visible() ? result : null;
    },
  };
  const source = createPresenceSource({
    client: guardedClient, session, enabled: true, now,
    readVisible: peers => guardedClient.action('presence.visible', {peers}),
  });

  function clear() {
    generation++;
    admitted = false;
    window.clearTimeout(timer);
    window.clearTimeout(refreshTimer);
    source.invalidate();
  }

  function refreshPeers() {
    window.clearTimeout(refreshTimer);
    if (!admitted || !visible()) return;
    source.refresh({clear: false});
    refreshTimer = window.setTimeout(refreshPeers, 4_000);
  }

  async function pulse() {
    if (running || !visible()) return;
    running = true;
    const current = generation;
    try {
      const result = await client.action('presence.heartbeat');
      if (current !== generation || !visible()) return;
      admitted = result === true;
      if (admitted) refreshPeers();
      else source.invalidate();
    } catch {
      admitted = false;
      source.invalidate();
    } finally {
      running = false;
      if (visible()) timer = window.setTimeout(pulse, current === generation ? 20_000 : 0);
    }
  }

  function foregroundChanged() {
    clear();
    void pulse();
  }

  const options = {signal: session.signal};
  document.addEventListener('visibilitychange', foregroundChanged, options);
  window.addEventListener('offline', clear, options);
  window.addEventListener('online', foregroundChanged, options);
  session.signal.addEventListener('abort', clear, {once: true});
  const ready = pulse();
  return {...source, async readSelf() { await ready; return source.readSelf(); }};
}
