// The private signing key stays on this install. Only the public key crosses
// the broker boundary during the existing one-time code redemption.
// All installed account capabilities share one renewal flight per browser.
// Keep actual device grants and token checks in the existing client fences.
export const installedSessionRenewals = new WeakMap();
const namespace = 'evercraft-private-social-renewal-v1';
const encode = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes)))
  .replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
const token = /^[A-Za-z0-9_-]{43}$/;

export function indexedDeviceKeys(browser) {
  async function run(mode, operation) {
    const db = await new Promise((resolve, reject) => {
      const request = browser.indexedDB.open('evercraft-social-device-keys', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('keys');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      return await new Promise((resolve, reject) => {
        const transaction = db.transaction('keys', mode);
        const request = operation(transaction.objectStore('keys'));
        transaction.oncomplete = () => resolve(request.result);
        transaction.onabort = () => reject(transaction.error);
      });
    } finally {
      db.close();
    }
  }
  return {
    put: (id, key) => run('readwrite', store => store.put(key, id)),
    get: id => run('readonly', store => store.get(id)),
    remove: id => run('readwrite', store => store.delete(id)),
  };
}

export function deviceRenewal({ keys, origin, post, now }) {
  async function check(response) {
    if (response.ok) return response.json();
    // An unavailable server or offline resume leaves the local session intact.
    throw Object.assign(Error('Account renewal unavailable'), { status: response.status === 401 ? 401 : 503 });
  }
  return {
    async enroll(id) {
      const pair = await crypto.subtle.generateKey({ name:'ECDSA', namedCurve:'P-256' }, false, ['sign','verify']);
      const { kty, crv, x, y } = await crypto.subtle.exportKey('jwk', pair.publicKey);
      await keys.put(id, pair.privateKey);
      return { kty, crv, x, y };
    },
    forget: id => keys.remove(id),
    async use(session, purpose) {
      const { device, keyId } = session;
      const key = await keys.get(keyId);
      if (!key) throw Object.assign(Error('Device key unavailable'), { status:401 });
      const { nonce, expires } = await check(await post('renewal/challenge', { device, purpose }));
      if (!token.test(nonce || '') || !Number.isFinite(expires) || expires <= now()) {
        throw Object.assign(Error('Invalid renewal challenge'), { status:503 });
      }
      const domain = purpose === 'revoke' ? namespace + '-revoke' : namespace;
      const proof = new TextEncoder().encode([domain, origin, device, nonce].join('\n'));
      const signature = encode(await crypto.subtle.sign({ name:'ECDSA', hash:'SHA-256' }, key, proof));
      return check(await post('renewal/' + purpose, { device, nonce, signature }));
    },
  };
}
