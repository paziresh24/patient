import { fireEvent, render, screen } from '@testing-library/react';
import type { MyWidgetSubscription } from './api';

const mockData: { items: MyWidgetSubscription[] } = { items: [] };
jest.mock('./api', () => ({
  ...jest.requireActual('./api'),
  useMyWidgetSubscriptions: () => ({ data: mockData.items }),
}));
jest.mock('@/modules/login/store/userInfo', () => ({
  useUserInfoStore: (pick: (s: unknown) => unknown) => pick({ info: { id: '42' } }),
}));
jest.mock('next/config', () => () => ({ publicRuntimeConfig: {}, serverRuntimeConfig: {} }));
jest.mock('../utils/analytics', () => ({ sendDoctorHomeEvent: jest.fn() }));

import { ActiveSubscriptionsCard } from './ActiveSubscriptionsCard';
import { cancelCopy } from './WidgetSubscriptionCancelSheet';
import { formatEndDay, formatToman } from './api';
import { useWidgetSubscriptionCancelStore } from './cancelStore';

const sub = (over: Partial<MyWidgetSubscription> = {}): MyWidgetSubscription => ({
  app_key: 'nskhh_yar',
  app_name: 'نسخه‌یار',
  subscription_id: 'A',
  plan_title: 'اشتراک ماهانه',
  plan_amount: 1200000,
  interval: 'monthly',
  is_trial: false,
  subscription_at: '2026-11-20 08:00:00.000Z',
  ending_at: '2026-12-21 23:59:59.999Z',
  auto_renew: true,
  refund: { eligible: false, amount: null, until: null },
  ...over,
});

// jsdom has no ResizeObserver (DsCollapsible measures its content with one)
(window as unknown as { ResizeObserver: unknown }).ResizeObserver = class {
  observe() {}
  disconnect() {}
};

window.matchMedia = (() => ({ matches: false, addEventListener() {}, removeEventListener() {} })) as never;

beforeEach(() => {
  window.localStorage.clear();
  useWidgetSubscriptionCancelStore.setState({ target: null });
});

test('rial → toman, end day read in UTC (not the next Tehran morning)', () => {
  expect(formatToman(1200000)).toBe('۱۲۰٬۰۰۰ تومان');
  expect(formatEndDay('2026-12-21 23:59:59.999Z')).toBe('۳۰ آذر');
});

test('the sheet says plainly whether money comes back', () => {
  expect(cancelCopy(sub({ refund: { eligible: true, amount: 1200000, until: null } }))).toBe(
    '۱۲۰٬۰۰۰ تومان کامل برمی‌گردد و اشتراک همین حالا بسته می‌شود.',
  );
  expect(cancelCopy(sub())).toContain('مبلغی برنمی‌گردد');
  expect(cancelCopy(sub({ is_trial: true }))).toContain('آزمایشی');
});

test('home card: only auto-renewing subscriptions, nothing without one', () => {
  mockData.items = [sub({ auto_renew: false })];
  const { container } = render(<ActiveSubscriptionsCard />);
  expect(container).toBeEmptyDOMElement();
});

test('home card: cancel opens the one confirm sheet for that widget', () => {
  mockData.items = [sub()];
  render(<ActiveSubscriptionsCard />);
  expect(screen.getByText('تمدید خودکار در ۳۰ آذر')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'لغو اشتراک' }));
  expect(useWidgetSubscriptionCancelStore.getState().target?.app_key).toBe('nskhh_yar');
});

test('home card: folding it is remembered', () => {
  mockData.items = [sub()];
  const { unmount } = render(<ActiveSubscriptionsCard />);
  const header = screen.getByRole('button', { name: /اشتراک‌های فعال/ });
  expect(header).toHaveAttribute('aria-expanded', 'true');
  fireEvent.click(header);
  expect(header).toHaveAttribute('aria-expanded', 'false');
  unmount();
  render(<ActiveSubscriptionsCard />);
  expect(screen.getByRole('button', { name: /اشتراک‌های فعال/ })).toHaveAttribute('aria-expanded', 'false');
});

test('home card: × closes the whole card and it stays closed; a new renewing widget brings it back', () => {
  mockData.items = [sub()];
  const { container, unmount } = render(<ActiveSubscriptionsCard />);
  fireEvent.click(screen.getByRole('button', { name: 'بستن' }));
  expect(container).toBeEmptyDOMElement();
  unmount();
  const again = render(<ActiveSubscriptionsCard />);
  expect(again.container).toBeEmptyDOMElement();
  again.unmount();
  mockData.items = [sub(), sub({ app_key: 'secretary', app_name: 'منشی' })];
  render(<ActiveSubscriptionsCard />);
  expect(screen.getByText('منشی')).toBeInTheDocument();
});
