/**
 * The no-category consult-bar A/B (owner, 2026-11-11): on search pages without a specialty (e.g. /s/?text=سردرد), half of
 * the terminals see the bar drawn like the specialty bar («rich»: doctors' photos + «گفت‌وگو با پزشک»), half today's
 * text-only bar («plain»). Off unless all three env values are set and valid.
 */
let mockEnv: Record<string, string | undefined> = {};
jest.mock('next/config', () => () => ({ publicRuntimeConfig: mockEnv, serverRuntimeConfig: {} }));

import {
  CONSULT_BAR_NOCAT_ATTR,
  __resetConsultBarNocatArm,
  consultBarNocatArmField,
  consultBarNocatBucket,
  consultBarNocatConfig,
  consultBarNocatScript,
  currentConsultBarNocatArm,
  decideConsultBarNocatArm,
  parseConsultBarNocatTime,
  runtimeConsultBarNocatConfig,
  syncConsultBarNocatArm,
} from './consultBarNocatExperiment';

const START = '2026-11-12T10:00:00+03:30';
const END = '2026-11-12T11:00:00+03:30';
const startMs = Date.parse(START);
const endMs = Date.parse(END);
const on = { CONSULT_BAR_NOCAT_RICH_PCT: '50', CONSULT_BAR_NOCAT_AB_START: START, CONSULT_BAR_NOCAT_AB_END: END };

const ids = (n: number) => Array.from({ length: n }, (_, i) => `t-${i}-${(i * 2654435761) % 1000003}`);
const setTerminal = (id: string | null) => {
  document.cookie = id ? `terminal_id=${encodeURIComponent(id)}; path=/` : 'terminal_id=; max-age=0; path=/';
};

afterEach(() => {
  jest.useRealTimers();
  mockEnv = {};
  setTerminal(null);
  document.documentElement.removeAttribute(CONSULT_BAR_NOCAT_ATTR);
  __resetConsultBarNocatArm();
});

describe('its own marker and salt', () => {
  it('uses its own <html> attribute, not the one of the removed !803 test', () => {
    expect(CONSULT_BAR_NOCAT_ATTR).toBe('data-consult-bar-nocat');
  });

  it('is not the same split as the !803 test (another salt): its arms do not follow the old ones', () => {
    // the !803 bucket of a terminal (salt «consult_bar:»), reproduced here
    const old = (t: string) => {
      let h = 0x811c9dc5;
      const s = `consult_bar:${t}`;
      for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 0x01000193);
      }
      h >>>= 0;
      h ^= h >>> 16;
      h = Math.imul(h, 0x85ebca6b);
      h ^= h >>> 13;
      h = Math.imul(h, 0xc2b2ae35);
      h ^= h >>> 16;
      return (h >>> 0) % 100;
    };
    const same = ids(2000).filter(id => old(id) === consultBarNocatBucket(id)).length;
    expect(same).toBeLessThan(100);
  });
});

describe('config from env', () => {
  it('is off when nothing is set (today’s page)', () => {
    expect(consultBarNocatConfig({})).toBeNull();
    expect(runtimeConsultBarNocatConfig()).toBeNull();
  });

  it('is off at 0, at a non-number, or without either bound', () => {
    expect(consultBarNocatConfig({ ...on, CONSULT_BAR_NOCAT_RICH_PCT: '0' })).toBeNull();
    expect(consultBarNocatConfig({ ...on, CONSULT_BAR_NOCAT_RICH_PCT: 'half' })).toBeNull();
    expect(consultBarNocatConfig({ ...on, CONSULT_BAR_NOCAT_AB_START: undefined })).toBeNull();
    expect(consultBarNocatConfig({ ...on, CONSULT_BAR_NOCAT_AB_END: '' })).toBeNull();
  });

  it('is off when the end is not after the start, or the window is longer than 7 days', () => {
    expect(consultBarNocatConfig({ ...on, CONSULT_BAR_NOCAT_AB_END: START })).toBeNull();
    expect(consultBarNocatConfig({ ...on, CONSULT_BAR_NOCAT_AB_END: '2026-11-20T10:00:00+03:30' })).toBeNull();
  });

  it('reads ISO with an explicit offset, epoch seconds and epoch ms; never a time without a zone', () => {
    expect(parseConsultBarNocatTime(START)).toBe(startMs);
    expect(parseConsultBarNocatTime('2026-11-12T06:30:00Z')).toBe(startMs);
    expect(parseConsultBarNocatTime(String(startMs / 1000))).toBe(startMs);
    expect(parseConsultBarNocatTime(String(startMs))).toBe(startMs);
    // server (UTC) and phone (Tehran) would read this differently
    expect(parseConsultBarNocatTime('2026-11-12T10:00:00')).toBeNull();
    expect(parseConsultBarNocatTime('tomorrow')).toBeNull();
    // V8 reads these, Safari may not: the server and an iPhone would disagree on the config (review 2026-11-11)
    expect(parseConsultBarNocatTime('2026-11-12T10:00:00+0330')).toBeNull();
    expect(parseConsultBarNocatTime('2026-11-12t06:30:00z')).toBeNull();
    expect(parseConsultBarNocatTime('2026-11-12T06:30:00.123456Z')).toBeNull();
    expect(parseConsultBarNocatTime('2026-11-12T06:30:00.123Z')).toBe(startMs + 123);
  });

  it('clamps the share to 100', () => {
    expect(consultBarNocatConfig({ ...on, CONSULT_BAR_NOCAT_RICH_PCT: '250' })).toEqual({ pct: 100, start: startMs, end: endMs });
  });
});

describe('arm of a terminal', () => {
  const config = { pct: 50, start: startMs, end: endMs };

  it('is the same every time for the same terminal', () => {
    ids(200).forEach(id => {
      const a = decideConsultBarNocatArm({ config, terminalId: id, now: startMs + 1 });
      expect(decideConsultBarNocatArm({ config, terminalId: id, now: endMs - 1 })).toBe(a);
    });
  });

  it('splits about half and half at 50', () => {
    const rich = ids(10000).filter(id => decideConsultBarNocatArm({ config, terminalId: id, now: startMs }) === 'rich').length;
    expect(rich).toBeGreaterThan(4800);
    expect(rich).toBeLessThan(5200);
  });

  it('is outside the test before the start, from the end on, and without a terminal', () => {
    expect(decideConsultBarNocatArm({ config, terminalId: 'abc', now: startMs - 1 })).toBeNull();
    expect(decideConsultBarNocatArm({ config, terminalId: 'abc', now: endMs })).toBeNull();
    expect(decideConsultBarNocatArm({ config, terminalId: undefined, now: startMs })).toBeNull();
    expect(decideConsultBarNocatArm({ config: null, terminalId: 'abc', now: startMs })).toBeNull();
  });

  it('the pre-paint script picks exactly the arm the code picks (no switch at hydration)', () => {
    jest.useFakeTimers().setSystemTime(startMs + 60_000);
    ids(300).forEach(id => {
      document.documentElement.removeAttribute(CONSULT_BAR_NOCAT_ATTR);
      setTerminal(id);
      // eslint-disable-next-line no-new-func
      new Function(consultBarNocatScript(config))();
      const expected = decideConsultBarNocatArm({ config, terminalId: id, now: Date.now() }) ?? 'off';
      expect(document.documentElement.getAttribute(CONSULT_BAR_NOCAT_ATTR)).toBe(expected);
    });
    expect(consultBarNocatBucket('x')).toBeGreaterThanOrEqual(0);
  });

  it('the script marks the page off outside the window', () => {
    jest.useFakeTimers().setSystemTime(endMs + 1);
    setTerminal('abc');
    // eslint-disable-next-line no-new-func
    new Function(consultBarNocatScript(config))();
    expect(document.documentElement.getAttribute(CONSULT_BAR_NOCAT_ATTR)).toBe('off');
  });
});

describe('arm of this page load (browser)', () => {
  const inRich = () =>
    ids(500).find(
      id => decideConsultBarNocatArm({ config: { pct: 50, start: startMs, end: endMs }, terminalId: id, now: startMs })! === 'rich',
    )!;

  it('env off: no arm, no field, nothing written on the page', () => {
    jest.useFakeTimers().setSystemTime(startMs + 1);
    setTerminal('abc');
    expect(currentConsultBarNocatArm()).toBeNull();
    expect(consultBarNocatArmField()).toEqual({});
    expect(document.documentElement.hasAttribute(CONSULT_BAR_NOCAT_ATTR)).toBe(false);
  });

  it('inside the window: the arm is decided once, written on <html>, and carried as consult_bar_nocat_arm', () => {
    mockEnv = on;
    jest.useFakeTimers().setSystemTime(startMs + 1);
    const id = inRich();
    setTerminal(id);
    expect(currentConsultBarNocatArm()).toBe('rich');
    expect(document.documentElement.getAttribute(CONSULT_BAR_NOCAT_ATTR)).toBe('rich');
    expect(consultBarNocatArmField()).toEqual({ consult_bar_nocat_arm: 'rich' });
  });

  it('adopts what the pre-paint script decided, even "off" (a terminal that appears later does not switch the page)', () => {
    mockEnv = on;
    jest.useFakeTimers().setSystemTime(startMs + 1);
    document.documentElement.setAttribute(CONSULT_BAR_NOCAT_ATTR, 'off');
    setTerminal(inRich());
    expect(currentConsultBarNocatArm()).toBeNull();
    expect(consultBarNocatArmField()).toEqual({});
  });

  it('a page load in an arm leaves the test at the end, on the next sync', () => {
    mockEnv = on;
    jest.useFakeTimers().setSystemTime(startMs + 1);
    setTerminal(inRich());
    expect(syncConsultBarNocatArm()).toBe('rich');
    jest.setSystemTime(endMs);
    // events stop carrying the arm at the end at once, before the bar goes back on the next search
    expect(consultBarNocatArmField()).toEqual({});
    expect(syncConsultBarNocatArm()).toBeNull();
    expect(document.documentElement.getAttribute(CONSULT_BAR_NOCAT_ATTR)).toBe('off');
    expect(consultBarNocatArmField()).toEqual({});
  });

  it('a malformed terminal cookie is outside the test, never an error', () => {
    mockEnv = on;
    jest.useFakeTimers().setSystemTime(startMs + 1);
    document.cookie = 'terminal_id=%E0%A4%A; path=/';
    expect(() => currentConsultBarNocatArm()).not.toThrow();
    expect(document.documentElement.getAttribute(CONSULT_BAR_NOCAT_ATTR)).toBe('off');
  });

  it('a terminal-less visitor stays on the plain bar, untagged', () => {
    mockEnv = on;
    jest.useFakeTimers().setSystemTime(startMs + 1);
    expect(currentConsultBarNocatArm()).toBeNull();
    expect(document.documentElement.getAttribute(CONSULT_BAR_NOCAT_ATTR)).toBe('off');
  });
});
