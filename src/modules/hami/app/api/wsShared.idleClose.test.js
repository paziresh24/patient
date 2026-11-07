class FakeWebSocket {
  static OPEN = 1;
  constructor(url) { this.url = url; this.readyState = 1; FakeWebSocket.last = this; setTimeout(() => this.onopen && this.onopen(), 0); }
  send() {}
  close() { this.readyState = 3; FakeWebSocket.closed += 1; if (this.onclose) this.onclose({ code: 1000 }); }
}
FakeWebSocket.closed = 0;

describe('wsShared: leaving the messenger closes the shared socket', () => {
  let ws;
  beforeEach(() => {
    jest.resetModules();
    jest.useFakeTimers();
    global.WebSocket = FakeWebSocket;
    FakeWebSocket.closed = 0;
    ws = require('./wsShared');
  });
  afterEach(() => jest.useRealTimers());

  it('closes after the idle delay and reports an idle (not error) status', () => {
    ws.ensureConnection('wss://x/ws');
    ws.scheduleCloseWhenIdle(1000);
    jest.advanceTimersByTime(999);
    expect(FakeWebSocket.closed).toBe(0);
    jest.advanceTimersByTime(2);
    expect(FakeWebSocket.closed).toBe(1);
    const status = ws.getConnectionStatus();
    expect(status.error).toBe(false);
    expect(status.canReconnect).toBe(false);
  });

  it('does not close when the messenger mounts again before the delay (remount / moving between chat pages)', () => {
    ws.ensureConnection('wss://x/ws');
    ws.scheduleCloseWhenIdle(1000);
    jest.advanceTimersByTime(500);
    ws.cancelScheduledClose();
    jest.advanceTimersByTime(5000);
    expect(FakeWebSocket.closed).toBe(0);
  });

  it('connects again when a chat page asks for the connection after it was closed', () => {
    ws.ensureConnection('wss://x/ws');
    ws.scheduleCloseWhenIdle(10);
    jest.advanceTimersByTime(20);
    const first = FakeWebSocket.last;
    ws.ensureConnection('wss://x/ws');
    expect(FakeWebSocket.last).not.toBe(first);
  });
});
