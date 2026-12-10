import test from 'node:test';
import assert from 'node:assert/strict';
import { pagesClient } from '../installed-social/pages-client-messaging.mjs';

const appURL = 'https://installed.fixture.invalid/';
const brokerURL = 'https://broker.fixture.invalid/';
const origin = new URL(appURL).origin;
const sessionKey = 'evercraft:installed-pilot:v1:session';
const pendingKey = 'evercraft:installed-pilot:v1:pending';
const hour = 3600000;

function installedFixture() {
  let now = 10000, serial = 0, publicKey, revoked = false, expires = 0, bearer, offline = false;
  const values = new Map([['ec5', '{"decks":{"gisa":{"cards":{"swamp":99}}}}']]);
  const keyStore = new Map(), navigations = [], actions = [];
  const device = 'D'.repeat(43), nonces = new Map();
  const token = () => String(++serial).padStart(43, '0');
  const browser = href => ({
    localStorage: {
      getItem: key => values.get(key),
      setItem: (key, value) => values.set(key, value),
      removeItem: key => values.delete(key),
    },
    history: { replaceState() {} },
    location: {
      href,
      assign: url => navigations.push(url),
      replace: url => navigations.push(url),
    },
  });
  const end = () => {
    bearer = token();
    expires = now + hour;
    return { access:bearer, expires };
  };
  const deny = () => Response.json({}, { status:401 });
  const transport = async (url, request) => {
    if (offline) throw new TypeError('Offline');
    const payload = JSON.parse(request.body);
    switch (url.pathname) {
      case '/account/social/redeem': {
        publicKey = await crypto.subtle.importKey('jwk', payload.deviceKey, { name:'ECDSA', namedCurve:'P-256' }, false, ['verify']);
        return Response.json({ ...end(), next:appURL + '#/home', device });
      }
      case '/account/social/renewal/challenge': {
        if (revoked || payload.device !== device) return deny();
        const nonce = token();
        nonces.set(nonce, payload.purpose);
        return Response.json({ nonce, expires:now + 60000 });
      }
      case '/account/social/renewal/renew':
      case '/account/social/renewal/revoke': {
        const purpose = url.pathname.split('/').at(-1);
        if (revoked || payload.device !== device || nonces.get(payload.nonce) !== purpose) return deny();
        const domain = 'evercraft-private-social-renewal-v1' + (purpose === 'revoke' ? '-revoke' : '');
        const message = new TextEncoder().encode([domain, origin, device, payload.nonce].join('\n'));
        const signature = Buffer.from(payload.signature, 'base64url');
        if (!await crypto.subtle.verify({ name:'ECDSA', hash:'SHA-256' }, publicKey, signature, message)) return deny();
        nonces.delete(payload.nonce);
        if (purpose === 'revoke') {
          revoked = true;
          return Response.json({ ok:true });
        }
        return Response.json(end());
      }
      case '/account/social/action':
        if (revoked || now >= expires || request.headers.Authorization !== 'Bearer ' + bearer) return deny();
        actions.push(payload.action);
        return Response.json({ data:payload.action });
      default: return new Response(null, {status:404});
    }
  };
  const client = href => pagesClient({
    browser:browser(href), appURL, brokerURL, now:() => now, transport, enrollRenewal:true,
    keys: { get:async id=>keyStore.get(id), put:async(id,key)=>keyStore.set(id,key), remove:async id=>keyStore.delete(id) },
  });
  async function signIn() {
    await client(appURL).login('home');
    const state = JSON.parse(values.get(pendingKey)).state;
    await client(appURL + 'account-social-callback.html#code=' + token() + '&state=' + state).finish();
  }
  return {
    signIn, client:() => client(appURL), values, navigations, actions, keyStore,
    tick:ms => now+=ms, revoke:() => revoked=true, offline:flag => offline=flag,
    replay:access => transport(new URL('/account/social/action', brokerURL),{
      body:JSON.stringify({action:'profile.read'}), headers:{Authorization:'Bearer ' + access},
    }),
  };
}

test('renewed install opens Profile, Friends and Messages without another redirect', async () => {
  const fixture = installedFixture();
  const deck = fixture.values.get('ec5');
  await fixture.signIn();
  assert.equal([...fixture.keyStore.values()][0].extractable,false);
  fixture.tick(hour+1);
  const client = fixture.client();
  fixture.offline(true);
  await assert.rejects(client.action('profile.read'), /Offline/);
  assert(fixture.values.has(sessionKey));
  fixture.offline(false);
  for (const action of ['profile.read','friends.read','messages.list']) assert.equal(await client.action(action),action);
  assert.deepEqual(fixture.actions,['profile.read','friends.read','messages.list']);
  assert.equal(fixture.navigations.length,2,'one login and one original callback');
  assert.equal(fixture.values.get('ec5'),deck);
});

test('sign-out revokes a renewed bearer and preserves saved decks', async () => {
  const fixture = installedFixture();
  const deck = fixture.values.get('ec5');
  await fixture.signIn();
  fixture.tick(hour+1);
  const client = fixture.client();
  await client.action('profile.read');
  const access = JSON.parse(fixture.values.get(sessionKey)).access;
  assert.equal((await fixture.replay(access)).status,200);
  await client.logout();
  assert.equal(fixture.keyStore.size,0);
  assert.equal(fixture.values.has(sessionKey),false);
  await assert.rejects(client.action('profile.read'),{status:401});
  assert.equal((await fixture.replay(access)).status,401);
  assert.equal(fixture.values.get('ec5'),deck);
});

test('revoked device fails closed on reopen', async () => {
  const fixture = installedFixture();
  await fixture.signIn();
  fixture.tick(hour+1);
  fixture.revoke();
  await assert.rejects(fixture.client().action('profile.read'),{status:401});
  assert.equal(fixture.values.has(sessionKey),false);
  assert.equal(fixture.keyStore.size,0);
  assert.equal(fixture.navigations.length,2);
});

test('Social renews when the server rejects a bearer that still looks valid locally', async () => {
  const fixture = installedFixture();
  const deck = fixture.values.get('ec5');
  await fixture.signIn();
  const original = JSON.parse(fixture.values.get(sessionKey));
  fixture.values.set(sessionKey, JSON.stringify({...original,expires:original.expires+hour}));
  fixture.tick(hour+1);
  assert.equal(await fixture.client().action('friends.read'),'friends.read');
  assert.notEqual(JSON.parse(fixture.values.get(sessionKey)).access,original.access);
  assert.deepEqual(fixture.actions,['friends.read']);
  assert.equal(fixture.navigations.length,2);
  assert.equal(fixture.values.get('ec5'),deck);
});
