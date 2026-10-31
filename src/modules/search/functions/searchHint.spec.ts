import { HINT_CONTROL, HINT_ROTATING, hintArm, hintPlaceholder, parseHintPercent, nextHintStep } from './searchHint';

const ids = Array.from({ length: 3000 }, (_, i) => `clinic-${i}.${(i * 7919) % 100000}`);

describe('home search hint experiment', () => {
  it('the control text is the one the owner asked for, and every rotating hint starts with «مثلاً:»', () => {
    expect(HINT_CONTROL).toBe('جستجو در پذیرش۲۴');
    expect(HINT_ROTATING).toHaveLength(8);
    HINT_ROTATING.forEach(h => expect(h.startsWith('مثلاً: ')).toBe(true));
    // no real doctor's name in a hint (owner decision: it would favour one doctor)
    HINT_ROTATING.forEach(h => expect(h.replace(/دکتر (خوب|اطفال)|کدوم دکتر/g, '')).not.toMatch(/دکتر/));
  });

  it('percent: an integer 0..100, anything else is off', () => {
    expect(parseHintPercent('30')).toBe(30);
    expect(parseHintPercent(' 100 ')).toBe(100);
    expect(parseHintPercent('250')).toBe(100);
    expect(parseHintPercent(undefined)).toBe(0);
    expect(parseHintPercent('abc')).toBe(0);
    expect(parseHintPercent('-5')).toBe(0);
  });

  it('is off (null) with no percent, no terminal, or inside the installed app', () => {
    expect(hintArm({ terminalId: 'clinic-1.2', percent: 0, isApp: false })).toBeNull();
    expect(hintArm({ terminalId: undefined, percent: 100, isApp: false })).toBeNull();
    expect(hintArm({ terminalId: 'clinic-1.2', percent: 100, isApp: true })).toBeNull();
  });

  it('is deterministic for the same terminal', () => {
    expect(hintArm({ terminalId: 'clinic-abc.1', percent: 100, isApp: false })).toBe(hintArm({ terminalId: 'clinic-abc.1', percent: 100, isApp: false }));
  });

  it('at 100% the three arms split about a third each', () => {
    const c: Record<string, number> = { current: 0, control: 0, rotating: 0 };
    ids.forEach(id => (c[hintArm({ terminalId: id, percent: 100, isApp: false })!] += 1));
    Object.values(c).forEach(n => {
      expect(n).toBeGreaterThan(ids.length * 0.3);
      expect(n).toBeLessThan(ids.length * 0.37);
    });
  });

  it('at 30% about 30% of terminals enter the experiment', () => {
    const entered = ids.filter(id => hintArm({ terminalId: id, percent: 30, isApp: false }) !== null).length;
    expect(entered / ids.length).toBeGreaterThan(0.27);
    expect(entered / ids.length).toBeLessThan(0.33);
  });

  it('raising the percent never moves a terminal out of its arm', () => {
    ids.slice(0, 500).forEach(id => {
      const a = hintArm({ terminalId: id, percent: 20, isApp: false });
      if (a) expect(hintArm({ terminalId: id, percent: 60, isApp: false })).toBe(a);
    });
  });

  it('text per arm: current keeps the page default, control and rotating are fixed texts', () => {
    expect(hintPlaceholder({ arm: null, step: 0 })).toBeUndefined();
    expect(hintPlaceholder({ arm: 'current', step: 0 })).toBeUndefined();
    expect(hintPlaceholder({ arm: 'control', step: 5 })).toBe(HINT_CONTROL);
    expect(hintPlaceholder({ arm: 'rotating', step: 0 })).toBe(HINT_ROTATING[0]);
    expect(hintPlaceholder({ arm: 'rotating', step: 9 })).toBe(HINT_ROTATING[1]);
  });

  it('the step advances in a loop', () => {
    expect(nextHintStep(0)).toBe(1);
    expect(nextHintStep(HINT_ROTATING.length - 1)).toBe(0);
  });
});
