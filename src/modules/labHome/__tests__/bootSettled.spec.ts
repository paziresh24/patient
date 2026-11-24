/** GTM gate of the lean home (bootSettled.ts): opens at the end of the boot chain or after the first interaction + idle. */
const flush = () => new Promise(resolve => setTimeout(resolve, 0));

describe('whenBootSettledOrInteraction', () => {
  beforeEach(() => {
    jest.resetModules();
    // no requestIdleCallback in jsdom: nextIdle falls back to a short timeout
    delete (window as any).requestIdleCallback;
  });

  it('stays closed until the boot chain marks itself settled', async () => {
    const { markBootSettled, whenBootSettledOrInteraction } = await import('../bootSettled');
    const opened = jest.fn();
    void whenBootSettledOrInteraction().then(opened);
    await new Promise(resolve => setTimeout(resolve, 400));
    expect(opened).not.toHaveBeenCalled();
    markBootSettled();
    await flush();
    expect(opened).toHaveBeenCalledTimes(1);
  });

  it('opens after the first interaction (then an idle moment), even with the chain still running', async () => {
    const { whenBootSettledOrInteraction } = await import('../bootSettled');
    const opened = jest.fn();
    void whenBootSettledOrInteraction().then(opened);
    window.dispatchEvent(new Event('pointerdown'));
    expect(opened).not.toHaveBeenCalled();
    await new Promise(resolve => setTimeout(resolve, 400));
    expect(opened).toHaveBeenCalledTimes(1);
  });

  it('counts an interaction that came before the session island asked (listening starts at boot)', async () => {
    const { whenBootSettledOrInteraction } = await import('../bootSettled');
    // the page calls it at mount
    void whenBootSettledOrInteraction();
    window.dispatchEvent(new Event('touchstart'));
    await new Promise(resolve => setTimeout(resolve, 400));
    // the session island asks later: same, already open gate
    const opened = jest.fn();
    await whenBootSettledOrInteraction().then(opened);
    expect(opened).toHaveBeenCalledTimes(1);
  });

  it('opens by itself after the cap when the chain never settles and nobody interacts', async () => {
    jest.useFakeTimers();
    try {
      const { whenBootSettledOrInteraction, SETTLE_CAP_MS } = await import('../bootSettled');
      const opened = jest.fn();
      void whenBootSettledOrInteraction().then(opened);
      jest.advanceTimersByTime(SETTLE_CAP_MS - 1);
      await Promise.resolve();
      expect(opened).not.toHaveBeenCalled();
      jest.advanceTimersByTime(1);
      await Promise.resolve();
      await Promise.resolve();
      expect(opened).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });
});
