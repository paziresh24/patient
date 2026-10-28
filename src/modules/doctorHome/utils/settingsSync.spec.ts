import { QueryClient } from '@tanstack/react-query';

const flush = () => new Promise(resolve => setTimeout(resolve, 0));
const KEY = ['demo', 'list'];

const load = () => {
  let api: typeof import('./settingsSync');
  jest.isolateModules(() => {
    api = require('./settingsSync');
  });
  return api!;
};

beforeEach(() => {
  window.localStorage.clear();
  jest.useRealTimers();
});

test('a change shows in the cache at once and is sent in the order it was made', async () => {
  const { defineSync, startSettingsSync } = load();
  const sent: string[] = [];
  const queryClient = new QueryClient();
  queryClient.setQueryData(KEY, ['a']);
  const add = defineSync<{ item: string }>('demo.add', {
    run: async ({ item }) => {
      sent.push(item);
    },
    targets: ({ item }) => [{ key: KEY, apply: (d: string[]) => (d.includes(item) ? d : [...d, item]) }],
  });
  startSettingsSync(queryClient);
  add({ item: 'b' });
  add({ item: 'c' });
  expect(queryClient.getQueryData(KEY)).toEqual(['a', 'b', 'c']);
  await flush();
  await flush();
  expect(sent).toEqual(['b', 'c']);
});

test('changes left by a refresh are sent when the app loads again and drawn over the fresh read', async () => {
  const first = load();
  const run = jest.fn().mockResolvedValue(undefined);
  const define = (api: typeof first) =>
    api.defineSync<{ item: string }>('demo.add', {
      run,
      targets: ({ item }) => [{ key: KEY, apply: (d: string[]) => (d.includes(item) ? d : [...d, item]) }],
    });
  // The first page load: the server never answers, so the change stays in the list.
  run.mockReturnValueOnce(new Promise(() => {}));
  const add = define(first);
  first.startSettingsSync(new QueryClient());
  add({ item: 'b' });
  expect(JSON.parse(window.localStorage.getItem('p24-settings-sync') as string)).toHaveLength(1);

  // «Refresh»: a new copy of the module reads the list from localStorage; the server is still slow.
  run.mockReturnValueOnce(new Promise(() => {}));
  const second = load();
  define(second);
  const queryClient = new QueryClient();
  second.startSettingsSync(queryClient);
  expect(second.useSettingsSyncStore.getState().ops).toHaveLength(1);
  // A fresh read (without the change) arrives: the waiting change is drawn over it again.
  queryClient.setQueryData(KEY, ['a']);
  await queryClient.fetchQuery(KEY, () => Promise.resolve(['a']));
  expect(queryClient.getQueryData(KEY)).toEqual(['a', 'b']);
  await flush();
  expect(run).toHaveBeenCalledTimes(2);
});

test('a failing change is tried again instead of being dropped', async () => {
  jest.useFakeTimers();
  const { defineSync, startSettingsSync, useSettingsSyncStore } = load();
  const run = jest.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined);
  const queryClient = new QueryClient();
  queryClient.setQueryData(KEY, [1]);
  const set = defineSync<{ on: boolean }>('demo.set', { run, targets: () => [{ key: KEY, apply: () => [2] }] });
  startSettingsSync(queryClient);
  set({ on: true });
  await Promise.resolve();
  await Promise.resolve();
  expect(useSettingsSyncStore.getState().ops).toHaveLength(1);
  expect(queryClient.getQueryData(KEY)).toEqual([2]);
  await jest.advanceTimersByTimeAsync(2_100);
  expect(run).toHaveBeenCalledTimes(2);
  expect(useSettingsSyncStore.getState().ops).toHaveLength(0);
});

test('a refusal from the server is not retried: the change is dropped and the screen shows what the server has', async () => {
  const { defineSync, startSettingsSync, useSettingsSyncStore } = load();
  const run = jest.fn().mockRejectedValue({ response: { status: 403 } });
  const queryClient = new QueryClient();
  queryClient.setQueryData(KEY, [1]);
  const invalidate = jest.spyOn(queryClient, 'invalidateQueries');
  const set = defineSync<{ on: boolean }>('demo.refused', { run, targets: () => [{ key: KEY, apply: () => [2] }] });
  startSettingsSync(queryClient);
  set({ on: true });
  await flush();
  await flush();
  expect(run).toHaveBeenCalledTimes(1);
  expect(useSettingsSyncStore.getState().ops).toHaveLength(0);
  expect(invalidate).toHaveBeenCalledWith(KEY);
});
