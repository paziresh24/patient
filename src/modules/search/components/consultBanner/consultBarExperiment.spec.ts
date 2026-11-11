/**
 * The 1-hour consult-bar A/B (owner, 2026-11-11): half of the terminals see the bar as it was before 2026-10-31 (MR !647),
 * half today's slim bar. Off unless all three env values are set and valid.
 */
let mockEnv: Record<string, string | undefined> = {};
jest.mock('next/config', () => () => ({ publicRuntimeConfig: mockEnv, serverRuntimeConfig: {} }));

import {
  CONSULT_BAR_ATTR,
  __resetConsultBarArm,
  consultBarArmField,
  consultBarBucket,
  consultBarConfig,
  consultBarScript,
  currentConsultBarArm,
  decideConsultBarArm,
  parseConsultBarTime,
  runtimeConsultBarConfig,
  syncConsultBarArm,
} from './consultBarExperiment';

const START = '2026-11-12T10:00:00+03:30';
const END = '2026-11-12T11:00:00+03:30';
const startMs = Date.parse(START);
const endMs = Date.parse(END);
const on = { CONSULT_BAR_FULL_PCT: '50', CONSULT_BAR_AB_START: START, CONSULT_BAR_AB_END: END };

const ids = (n: number) => Array.from({ length: n }, (_, i) => `t-${i}-${(i * 2654435761) % 1000003}`);
const setTerminal = (id: string | null) => {
  document.cookie = id ? `terminal_id=${encodeURIComponent(id)}; path=/` : 'terminal_id=; max-age=0; path=/';
};

afterEach(() => {
  jest.useRealTimers();
  mockEnv = {};
  setTerminal(null);
  document.documentElement.removeAttribute(CONSULT_BAR_ATTR);
  __resetConsultBarArm();
});

describe('config from env', () => {
  it('is off when nothing is set (today’s page)', () => {
    expect(consultBarConfig({})).toBeNull();
    expect(runtimeConsultBarConfig()).toBeNull();
  });

  it('is off at 0, at a non-number, or without either bound', () => {
    expect(consultBarConfig({ ...on, CONSULT_BAR_FULL_PCT: '0' })).toBeNull();
    expect(consultBarConfig({ ...on, CONSULT_BAR_FULL_PCT: 'half' })).toBeNull();
    expect(consultBarConfig({ ...on, CONSULT_BAR_AB_START: undefined })).toBeNull();
    expect(consultBarConfig({ ...on, CONSULT_BAR_AB_END: '' })).toBeNull();
  });

  it('is off when the end is not after the start, or the window is longer than 7 days', () => {
    expect(consultBarConfig({ ...on, CONSULT_BAR_AB_END: START })).toBeNull();
    expect(consultBarConfig({ ...on, CONSULT_BAR_AB_END: '2026-11-20T10:00:00+03:30' })).toBeNull();
  });

  it('reads ISO with an explicit offset, epoch seconds and epoch ms; never a time without a zone', () => {
    expect(parseConsultBarTime(START)).toBe(startMs);
    expect(parseConsultBarTime('2026-11-12T06:30:00Z')).toBe(startMs);
    expect(parseConsultBarTime(String(startMs / 1000))).toBe(startMs);
    expect(parseConsultBarTime(String(startMs))).toBe(startMs);
    // server (UTC) and phone (Tehran) would read this differently
    expect(parseConsultBarTime('2026-11-12T10:00:00')).toBeNull();
    expect(parseConsultBarTime('tomorrow')).toBeNull();
    // V8 reads these, Safari may not: the server and an iPhone would disagree on the config (review 2026-11-11)
    expect(parseConsultBarTime('2026-11-12T10:00:00+0330')).toBeNull();
    expect(parseConsultBarTime('2026-11-12t06:30:00z')).toBeNull();
    expect(parseConsultBarTime('2026-11-12T06:30:00.123456Z')).toBeNull();
    expect(parseConsultBarTime('2026-11-12T06:30:00.123Z')).toBe(startMs + 123);
  });

  it('clamps the share to 100', () => {
    expect(consultBarConfig({ ...on, CONSULT_BAR_FULL_PCT: '250' })).toEqual({ pct: 100, start: startMs, end: endMs });
  });
});

describe('arm of a terminal', () => {
  const config = { pct: 50, start: startMs, end: endMs };

  it('is the same every time for the same terminal', () => {
    ids(200).forEach(id => {
      const a = decideConsultBarArm({ config, terminalId: id, now: startMs + 1 });
      expect(decideConsultBarArm({ config, terminalId: id, now: endMs - 1 })).toBe(a);
    });
  });

  it('splits about half and half at 50', () => {
    const full = ids(10000).filter(id => decideConsultBarArm({ config, terminalId: id, now: startMs }) === 'full').length;
    expect(full).toBeGreaterThan(4800);
    expect(full).toBeLessThan(5200);
  });

  it('is outside the test before the start, from the end on, and without a terminal', () => {
    expect(decideConsultBarArm({ config, terminalId: 'abc', now: startMs - 1 })).toBeNull();
    expect(decideConsultBarArm({ config, terminalId: 'abc', now: endMs })).toBeNull();
    expect(decideConsultBarArm({ config, terminalId: undefined, now: startMs })).toBeNull();
    expect(decideConsultBarArm({ config: null, terminalId: 'abc', now: startMs })).toBeNull();
  });

  it('the pre-paint script picks exactly the arm the code picks (no switch at hydration)', () => {
    jest.useFakeTimers().setSystemTime(startMs + 60_000);
    ids(300).forEach(id => {
      document.documentElement.removeAttribute(CONSULT_BAR_ATTR);
      setTerminal(id);
      // eslint-disable-next-line no-new-func
      new Function(consultBarScript(config))();
      const expected = decideConsultBarArm({ config, terminalId: id, now: Date.now() }) ?? 'off';
      expect(document.documentElement.getAttribute(CONSULT_BAR_ATTR)).toBe(expected);
    });
    expect(consultBarBucket('x')).toBeGreaterThanOrEqual(0);
  });

  it('the script marks the page off outside the window', () => {
    jest.useFakeTimers().setSystemTime(endMs + 1);
    setTerminal('abc');
    // eslint-disable-next-line no-new-func
    new Function(consultBarScript(config))();
    expect(document.documentElement.getAttribute(CONSULT_BAR_ATTR)).toBe('off');
  });
});

describe('arm of this page load (browser)', () => {
  const inFull = () => ids(500).find(id => decideConsultBarArm({ config: { pct: 50, start: startMs, end: endMs }, terminalId: id, now: startMs })! === 'full')!;

  it('env off: no arm, no field, nothing written on the page', () => {
    jest.useFakeTimers().setSystemTime(startMs + 1);
    setTerminal('abc');
    expect(currentConsultBarArm()).toBeNull();
    expect(consultBarArmField()).toEqual({});
    expect(document.documentElement.hasAttribute(CONSULT_BAR_ATTR)).toBe(false);
  });

  it('inside the window: the arm is decided once, written on <html>, and carried as consult_bar_arm', () => {
    mockEnv = on;
    jest.useFakeTimers().setSystemTime(startMs + 1);
    const id = inFull();
    setTerminal(id);
    expect(currentConsultBarArm()).toBe('full');
    expect(document.documentElement.getAttribute(CONSULT_BAR_ATTR)).toBe('full');
    expect(consultBarArmField()).toEqual({ consult_bar_arm: 'full' });
  });

  it('adopts what the pre-paint script decided, even "off" (a terminal that appears later does not switch the page)', () => {
    mockEnv = on;
    jest.useFakeTimers().setSystemTime(startMs + 1);
    document.documentElement.setAttribute(CONSULT_BAR_ATTR, 'off');
    setTerminal(inFull());
    expect(currentConsultBarArm()).toBeNull();
    expect(consultBarArmField()).toEqual({});
  });

  it('a page load in an arm leaves the test at the end, on the next sync', () => {
    mockEnv = on;
    jest.useFakeTimers().setSystemTime(startMs + 1);
    setTerminal(inFull());
    expect(syncConsultBarArm()).toBe('full');
    jest.setSystemTime(endMs);
    // events stop carrying the arm at the end at once, before the bar goes back on the next search
    expect(consultBarArmField()).toEqual({});
    expect(syncConsultBarArm()).toBeNull();
    expect(document.documentElement.getAttribute(CONSULT_BAR_ATTR)).toBe('off');
    expect(consultBarArmField()).toEqual({});
  });

  it('a malformed terminal cookie is outside the test, never an error', () => {
    mockEnv = on;
    jest.useFakeTimers().setSystemTime(startMs + 1);
    document.cookie = 'terminal_id=%E0%A4%A; path=/';
    expect(() => currentConsultBarArm()).not.toThrow();
    expect(document.documentElement.getAttribute(CONSULT_BAR_ATTR)).toBe('off');
  });

  it('a terminal-less visitor stays on the slim bar, untagged', () => {
    mockEnv = on;
    jest.useFakeTimers().setSystemTime(startMs + 1);
    expect(currentConsultBarArm()).toBeNull();
    expect(document.documentElement.getAttribute(CONSULT_BAR_ATTR)).toBe('off');
  });
});
