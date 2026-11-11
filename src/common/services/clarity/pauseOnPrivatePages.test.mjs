import test from 'node:test';
import assert from 'node:assert/strict';

test('only the messenger and call screens are kept out of Clarity', async () => {
  const { isClarityFreePath } = await import('./pauseOnPrivatePages.ts');
  assert.equal(isClarityFreePath('/_/chats/[[...slug]]'), true);
  assert.equal(isClarityFreePath('/_/calls/room'), true);
  assert.equal(isClarityFreePath('/_/calls/lock'), true);
  assert.equal(isClarityFreePath('/_'), false);
  assert.equal(isClarityFreePath('/dr/[slug]'), false);
  assert.equal(isClarityFreePath('/'), false);
});

test('stops Clarity on a chat page once it has loaded, and starts it again outside', async () => {
  const calls = [];
  const fn = (...a) => calls.push(a[0]);
  fn.v = '0.8.77';
  globalThis.window = { clarity: fn };
  const { syncClarityForPath } = await import('./pauseOnPrivatePages.ts?x=2');
  syncClarityForPath('/_/chats/[[...slug]]');
  syncClarityForPath('/_/calls/room');
  syncClarityForPath('/_');
  syncClarityForPath('/dr/[slug]');
  assert.deepEqual(calls, ['stop', 'start']);
  delete globalThis.window;
});
