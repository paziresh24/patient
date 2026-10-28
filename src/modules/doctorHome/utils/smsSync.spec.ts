import { resetSmsSync, wantSms, withWants } from './smsSync';

let serverReads: Array<Array<{ events: string; receivers: string; channels: string; content: string }>> = [];
const mockSave = jest.fn((_input: unknown) => Promise.resolve());
const mockDelete = jest.fn((_rule: unknown) => Promise.resolve());

jest.mock('next/config', () => () => ({ publicRuntimeConfig: {} }));
jest.mock('../apis/appointmentNotifications', () => ({
  ...jest.requireActual('../apis/appointmentNotifications'),
  // Each read takes the next prepared answer; the last one repeats.
  getSmsRules: () => Promise.resolve(serverReads.length > 1 ? serverReads.shift() : serverReads[0]),
  saveSmsRule: (input: unknown) => mockSave(input),
  deleteSmsRule: (rule: unknown) => mockDelete(rule),
}));

const rule = (events: string, receivers: string, content = 'متن واقعی') => ({ events, receivers, channels: 'sms', content });

beforeEach(() => {
  jest.clearAllMocks();
  resetSmsSync();
  localStorage.clear();
});

test('a switched-off message is hidden at once and stays wanted until two reads agree', async () => {
  const real = rule('delete-book', 'patient');
  // The server deletes, then a stale read still shows the rule, then it is really gone.
  serverReads = [[real], [], [real], [real], [real], [real], [real], []];
  wantSms(7, 'delete-book', 'patient', { on: false });
  expect(withWants(7, [real])).toEqual([]);
  await new Promise(resolve => setTimeout(resolve, 26_000));
  // The stale read caused a second delete, always with the server's own rule (its exact text).
  expect(mockDelete).toHaveBeenCalledTimes(2);
  expect(mockDelete).toHaveBeenCalledWith(real);
  expect(localStorage.getItem('p24-sms-wanted')).toBeNull();
}, 35_000);

test('the wanted state survives a reload and is shown over an old list', () => {
  wantSms(7, 'submit-book', 'assistant', { on: true });
  expect(JSON.parse(localStorage.getItem('p24-sms-wanted') as string).wants['submit-book:assistant'].on).toBe(true);
  expect(withWants(7, []).map(r => `${r.events}:${r.receivers}`)).toEqual(['submit-book:assistant']);
  expect(withWants(8, [])).toEqual([]); // another account never sees it
});
