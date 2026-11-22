import test from 'node:test';
import assert from 'node:assert/strict';

function fakeDom() {
  const classes = new Set();
  return {
    classes,
    document: { body: { classList: { toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)) } } },
  };
}

test('the stub queues calls instead of throwing, and keeps an existing ym', async () => {
  const { METRIKA_STUB_SCRIPT } = await import('./metrika.ts');
  const window = {};
  new Function('window', METRIKA_STUB_SCRIPT)(window);
  window.ym(97948198, 'reachGoal', 'booking:factor');
  assert.deepEqual([...window.ym.a[0]], [97948198, 'reachGoal', 'booking:factor']);
  assert.equal(typeof window.ym.l, 'number');
  const real = () => {};
  const w2 = { ym: real };
  new Function('window', METRIKA_STUB_SCRIPT)(w2);
  assert.equal(w2.ym, real);
});

test('site counter everywhere, search counter on /s, nothing on private screens', async () => {
  const { countersForPath, METRIKA_SITE_COUNTER: S, METRIKA_SEARCH_COUNTER: Q } = await import('./metrika.ts');
  assert.deepEqual(countersForPath('/'), [S]);
  assert.deepEqual(countersForPath('/dr/[slug]'), [S]);
  assert.deepEqual(countersForPath('/s/[[...params]]'), [S, Q]);
  assert.deepEqual(countersForPath('/s/jahannama'), [S, Q]);
  assert.deepEqual(countersForPath('/search'), [S]);
  assert.deepEqual(countersForPath('/_/chats/[[...slug]]'), []);
  assert.deepEqual(countersForPath('/_/calls/room'), []);
});

test('init once per counter with defer, one hit per URL, referer chain, private screens hidden', async () => {
  const calls = [];
  const dom = fakeDom();
  globalThis.window = { ym: (...a) => calls.push(a) };
  globalThis.document = dom.document;
  const m = await import('./metrika.ts?x=2');
  const S = m.METRIKA_SITE_COUNTER;
  const Q = m.METRIKA_SEARCH_COUNTER;

  m.trackMetrikaPage('/', 'https://www.paziresh24.com/', 'https://google.com/');
  m.trackMetrikaPage('/', 'https://www.paziresh24.com/'); // same URL again (re-render): no second hit
  m.trackMetrikaPage('/s/[[...params]]', 'https://www.paziresh24.com/s/tehran/');
  m.trackMetrikaPage('/_/chats/[[...slug]]', 'https://www.paziresh24.com/_/chats/1/');
  assert.ok(dom.classes.has('ym-hide-content') && dom.classes.has('ym-disable-keys'));
  m.trackMetrikaPage('/dr/[slug]', 'https://www.paziresh24.com/dr/x/');
  assert.equal(dom.classes.size, 0);
  m.trackMetrikaPage('/_/chats/[[...slug]]', 'https://www.paziresh24.com/_/chats/1/');
  m.trackMetrikaPage('/dr/[slug]', 'https://www.paziresh24.com/dr/x/'); // back to the same public page: counted again

  const inits = calls.filter(c => c[1] === 'init');
  assert.deepEqual(inits.map(c => c[0]), [S, Q]);
  assert.ok(inits.every(c => c[2].defer === true));
  assert.equal(inits.find(c => c[0] === Q)[2].webvisor, true);

  const hits = calls.filter(c => c[1] === 'hit').map(c => [c[0], c[2], c[3].referer]);
  assert.deepEqual(hits, [
    [S, 'https://www.paziresh24.com/', 'https://google.com/'],
    [S, 'https://www.paziresh24.com/s/tehran/', 'https://www.paziresh24.com/'],
    [Q, 'https://www.paziresh24.com/s/tehran/', 'https://www.paziresh24.com/'],
    [S, 'https://www.paziresh24.com/dr/x/', 'https://www.paziresh24.com/s/tehran/'],
    [S, 'https://www.paziresh24.com/dr/x/', 'https://www.paziresh24.com/dr/x/'],
  ]);
  delete globalThis.window;
  delete globalThis.document;
});

test('a throwing ym never escapes', async () => {
  globalThis.window = {
    ym: () => {
      throw new Error('boom');
    },
  };
  globalThis.document = fakeDom().document;
  const m = await import('./metrika.ts?x=3');
  assert.doesNotThrow(() => m.trackMetrikaPage('/', 'https://www.paziresh24.com/a/'));
  delete globalThis.window;
  delete globalThis.document;
});
