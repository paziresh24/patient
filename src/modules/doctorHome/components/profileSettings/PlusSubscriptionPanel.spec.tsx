import { render, screen } from '@testing-library/react';
import { PlusSubscriptionView } from './PlusSubscriptionPanel';
import type { MyPlusSubscription } from '../../../../lib/plus/plusClient';

jest.mock('next/config', () => () => ({ publicRuntimeConfig: {} }));
jest.mock('@/modules/login/store/userInfo', () => ({ useUserInfoStore: () => undefined }));

const now = 1794223523; // 2026-11-09
const sub = (over: Partial<NonNullable<MyPlusSubscription['subscription']>> = {}) => ({
  id: 's1',
  state: 'active' as const,
  free: true,
  months: null,
  paid_amount: 0,
  started: now - 3 * 86400,
  ends: 1797885000, // 1 Dey 1405 00:00 Tehran = end of 30 Azar
  remaining_days: 43,
  auto_renew: false,
  receipt_id: null,
  ...over,
});
const data = (over = {}, features = [{ title: 'پیام اطلاع‌رسانی نوبت', description: 'ارسال پیامک برای نوبت' }]): MyPlusSubscription => ({
  active: true,
  subscription: sub(over),
  features,
});

test('a free subscription: days left, start and last day, no price rows, no extra notes', () => {
  render(<PlusSubscriptionView data={data()} now={now} />);
  expect(screen.getByText('فعال')).toBeInTheDocument();
  expect(screen.getByText('۴۳')).toBeInTheDocument();
  expect(screen.getAllByText(/۳۰ آذر ۱۴۰۵/).length).toBeGreaterThan(0);
  expect(screen.queryByText('مبلغ پرداخت‌شده')).not.toBeInTheDocument();
  expect(screen.queryByText('تمدید خودکار')).not.toBeInTheDocument();
  expect(screen.queryByText(/هزینه‌ای از شما کم نمی‌شود/)).not.toBeInTheDocument();
  expect(screen.queryByText(/رایگان است/)).not.toBeInTheDocument();
});

test('a paid subscription shows plan, price and auto-renew', () => {
  render(<PlusSubscriptionView data={data({ free: false, months: 3, paid_amount: 1350000, auto_renew: true })} now={now} />);
  expect(screen.getByText('۳ ماهه')).toBeInTheDocument();
  expect(screen.getByText('مبلغ پرداخت‌شده')).toBeInTheDocument();
  expect(screen.getByText(/۱٬۳۵۰٬۰۰۰ تومان/)).toBeInTheDocument();
  expect(screen.getByText('روشن')).toBeInTheDocument();
});

test('lists what the subscription includes, and nothing when the product shows none', () => {
  const { rerender } = render(<PlusSubscriptionView data={data()} now={now} />);
  expect(screen.getByText('پیام اطلاع‌رسانی نوبت')).toBeInTheDocument();
  expect(screen.queryByText('ارسال پیامک برای نوبت')).not.toBeInTheDocument();
  rerender(<PlusSubscriptionView data={data({}, [])} now={now} />);
  expect(screen.queryByText('امکانات شما')).not.toBeInTheDocument();
});
