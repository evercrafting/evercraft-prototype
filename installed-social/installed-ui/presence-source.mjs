// Bridge the installed Pages transport to the badge views after the server
// explicitly advertises presence. One instance belongs to one Social session.
const peerStatuses = new Set(['online', 'idle', 'dnd']);
const preferences = new Set([...peerStatuses, 'invisible']);
const displayLifetime = 5_000;

export function createPresenceSource({client, enabled, session, now = Date.now, readVisible}) {
  if (enabled !== true || typeof client?.action !== 'function') return null;

  const peers = new Map();
  const active = () => !session.signal.aborted && session.isCurrent();

  // A mounted surface uses only its own peer's returned status. A batch is
  // shared by concurrent reads and released as soon as the request settles.
  let batch;
  function readPeer(peer) {
    if (!readVisible) return client.action('presence.read', {peer});
    if (!batch || batch.started) {
      const pending = {peers: new Set(), started: false};
      pending.result = Promise.resolve().then(() => {
        pending.started = true;
        const ids = [...pending.peers];
        const chunks = [];
        for (let index = 0; index < ids.length; index += 64) chunks.push(ids.slice(index, index + 64));
        return Promise.all(chunks.map(async chunk => {
          const rows = await readVisible(chunk);
          return Array.isArray(rows) ? rows.filter(row => chunk.includes(row?.peer)) : [];
        })).then(pages => pages.flat());
      });
      batch = pending;
      const finish = () => { if (batch === pending) batch = null; };
      void pending.result.then(finish, finish);
    }
    batch.peers.add(peer);
    return batch.result.then(rows => {
      if (!Array.isArray(rows)) return null;
      const matches = rows.filter(row => row?.peer === peer);
      return matches.length === 1 ? matches[0].state : null;
    });
  }

  async function refresh(peer, entry) {
    const request = {};
    entry.request = request;
    entry.pending = true;
    const expiresAt = now() + displayLifetime;
    const status = await Promise.resolve()
      .then(() => active() && entry.request === request
        ? readPeer(peer)
        : null)
      .catch(() => null);
    if (entry.request !== request || peers.get(peer) !== entry) return;
    const verdict = active() && now() < expiresAt && peerStatuses.has(status)
      ? {peer, allowed: true, status, expiresAt}
      : null;
    entry.pending = false;
    entry.verdict = verdict;
    for (const notify of entry.listeners) notify(verdict);
  }

  function invalidate(peer) {
    batch = null;
    const entries = peer === undefined ? peers.values() : [peers.get(peer)];
    for (const entry of entries) {
      if (!entry) continue;
      entry.request = null;
      entry.pending = false;
      entry.verdict = null;
      for (const notify of entry.listeners) notify(null);
    }
  }

  session.signal.addEventListener('abort', () => {
    invalidate();
    peers.clear();
  }, {once: true});

  return {
    subscribe(peer, notify) {
      if (!active()) return () => {};
      let entry = peers.get(peer);
      if (!entry) {
        entry = {listeners: new Set(), request: null, pending: false, verdict: null};
        peers.set(peer, entry);
      }
      entry.listeners.add(notify);
      if (entry.verdict?.expiresAt > now()) notify(entry.verdict);
      else if (!entry.pending) void refresh(peer, entry);
      return () => {
        entry.listeners.delete(notify);
        if (!entry.listeners.size && peers.get(peer) === entry) peers.delete(peer);
      };
    },
    invalidate,
    refresh({clear = true} = {}) {
      if (clear) invalidate();
      if (active()) for (const [peer, entry] of peers) if (!entry.pending) void refresh(peer, entry);
    },
    async readSelf() {
      if (!active()) return null;
      const status = await client.action('presence.self');
      return active() && preferences.has(status) ? status : null;
    },
    async setSelf(status) {
      if (!active() || !preferences.has(status)) return null;
      const result = await client.action('presence.set', {status});
      return active() && result === 'saved' ? result : null;
    },
  };
}
