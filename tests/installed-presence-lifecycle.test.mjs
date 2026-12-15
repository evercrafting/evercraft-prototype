import assert from 'node:assert/strict';
import {setImmediate as settle} from 'node:timers/promises';
import {test} from 'node:test';
import {mountPresenceLifecycle} from '../installed-social/installed-ui/presence-lifecycle.mjs';

test('offline clears peer status, reconnect ignores the old response, and logout clears the new status', async () => {
  const controller = new AbortController();
  const document = new EventTarget();
  const window = Object.assign(new EventTarget(), {
    navigator: {onLine: true},
    setTimeout,
    clearTimeout,
  });
  const reads = [];
  const statuses = [];
  const client = {
    action(action) {
      if (action === 'presence.heartbeat') return Promise.resolve(true);
      assert.equal(action, 'presence.visible');
      return new Promise(resolve => reads.push(resolve));
    },
  };
  const presence = mountPresenceLifecycle({
    client, document, window,
    session: {signal: controller.signal, isCurrent: () => true},
  });
  try {
    await settle();
    presence.subscribe('friend', verdict => statuses.push(verdict?.status ?? null));
    await settle();
    assert.equal(reads.length, 1);

    window.navigator.onLine = false;
    window.dispatchEvent(new Event('offline'));
    assert.equal(statuses.at(-1), null);

    window.navigator.onLine = true;
    window.dispatchEvent(new Event('online'));
    await settle();
    assert.equal(reads.length, 2);

    reads[1]([{peer: 'friend', state: 'dnd'}]);
    await settle();
    reads[0]([{peer: 'friend', state: 'online'}]);
    await settle();
    assert.equal(statuses.at(-1), 'dnd');
    assert.ok(!statuses.includes('online'));

    controller.abort();
    assert.equal(statuses.at(-1), null);
  } finally {
    controller.abort();
  }
});
