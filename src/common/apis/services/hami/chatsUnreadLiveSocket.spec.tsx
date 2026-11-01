import { act, renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { chatsUnreadCountQueryKey } from './chatsUnreadCount';
import {
  CLOSE_GRACE_MS,
  HAMI_WS_URL,
  MIN_REOPEN_GAP_MS,
  resetChatsUnreadLiveSocketForTests,
  useChatsUnreadLiveSocket,
} from './chatsUnreadLiveSocket';

class FakeSocket {
  static OPEN = 1;
  static instances: FakeSocket[] = [];
  readyState = 0;
  url: string;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  close = jest.fn(() => {
    this.readyState = 3;
  });
  send = jest.fn();
  constructor(url: string) {
    this.url = url;
    FakeSocket.instances.push(this);
  }
}

type Visibility = 'visible' | 'hidden';
let visibility: Visibility = 'visible';
const setVisibility = (value: Visibility) => {
  visibility = value;
  document.dispatchEvent(new Event('visibilitychange'));
};

beforeAll(() => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibility });
  (global as any).WebSocket = FakeSocket;
});

beforeEach(() => {
  jest.useFakeTimers();
  visibility = 'visible';
  FakeSocket.instances = [];
  resetChatsUnreadLiveSocketForTests();
});

afterEach(() => {
  resetChatsUnreadLiveSocketForTests();
  jest.useRealTimers();
});

const setup = () => {
  const client = new QueryClient();
  const wrapper = ({ children }: any) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const mount = (enabled = true) => renderHook(() => useChatsUnreadLiveSocket(enabled), { wrapper });
  return { client, mount };
};

it('asks Hami for a badge-only socket and sets the badge from unread_count_update', () => {
  const { client, mount } = setup();
  mount();
  expect(FakeSocket.instances).toHaveLength(1);
  expect(FakeSocket.instances[0].url).toBe(HAMI_WS_URL);
  expect(HAMI_WS_URL).toContain('purpose=unread_badge');

  act(() => FakeSocket.instances[0].onmessage?.({ data: JSON.stringify({ type: 'unread_count_update', total: 3 }) }));
  expect(client.getQueryData(chatsUnreadCountQueryKey)).toBe(3);
});

it('keeps one socket across page navigations (unmount + mount of the nav)', () => {
  const { mount } = setup();
  const first = mount();
  first.unmount();
  act(() => {
    jest.advanceTimersByTime(1_000);
  });
  mount();
  act(() => {
    jest.advanceTimersByTime(CLOSE_GRACE_MS * 2);
  });
  expect(FakeSocket.instances).toHaveLength(1);
  expect(FakeSocket.instances[0].close).not.toHaveBeenCalled();
});

it('closes only after the grace period once the last nav is gone', () => {
  const { mount } = setup();
  mount().unmount();
  act(() => {
    jest.advanceTimersByTime(CLOSE_GRACE_MS - 1);
  });
  expect(FakeSocket.instances[0].close).not.toHaveBeenCalled();
  act(() => {
    jest.advanceTimersByTime(1);
  });
  expect(FakeSocket.instances[0].close).toHaveBeenCalled();
});

it('a short app switch keeps the socket; a long one closes it', () => {
  const { mount } = setup();
  mount();
  act(() => setVisibility('hidden'));
  act(() => {
    jest.advanceTimersByTime(10_000);
  });
  act(() => setVisibility('visible'));
  act(() => {
    jest.advanceTimersByTime(CLOSE_GRACE_MS * 2);
  });
  expect(FakeSocket.instances).toHaveLength(1);
  expect(FakeSocket.instances[0].close).not.toHaveBeenCalled();

  act(() => setVisibility('hidden'));
  act(() => {
    jest.advanceTimersByTime(CLOSE_GRACE_MS);
  });
  expect(FakeSocket.instances[0].close).toHaveBeenCalled();
});

it('does not reopen faster than MIN_REOPEN_GAP_MS after a drop', () => {
  const { mount } = setup();
  mount();
  act(() => FakeSocket.instances[0].onclose?.());
  mount();
  expect(FakeSocket.instances).toHaveLength(1);
  act(() => {
    jest.advanceTimersByTime(MIN_REOPEN_GAP_MS);
  });
  expect(FakeSocket.instances).toHaveLength(2);
});

it('opens nothing when disabled (guest or desktop)', () => {
  const { mount } = setup();
  mount(false);
  expect(FakeSocket.instances).toHaveLength(0);
});
