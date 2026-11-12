import { fireEvent, render, screen } from '@testing-library/react';
import { PlusIntroView, PlusSubscriptionView, ProGiftInvoice, SmsCreditUsage, planPrice } from './PlusSubscriptionPanel';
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
  expect(screen.getByText('ارسال پیامک برای نوبت')).toBeInTheDocument();
  rerender(<PlusSubscriptionView data={data({}, [])} now={now} />);
  expect(screen.queryByText('امکانات شما')).not.toBeInTheDocument();
});

describe('PlusIntroView (no running subscription)', () => {
  const intro = (over: Partial<MyPlusSubscription> = {}): MyPlusSubscription => ({
    active: false,
    subscription: null,
    features: [{ title: 'پیام اطلاع‌رسانی نوبت', description: 'ارسال پیامک برای نوبت' }],
    promo_until: 1797885000,
    ...over,
  });

  test('during the gift period: what Pro includes, the dated sequence with the SMS gift credit and no price, and the activate button', () => {
    const onActivate = jest.fn();
    render(<PlusIntroView data={intro({ plans: [{ months: 1, amount: 2000000 }] })} onActivate={onActivate} />);
    expect(screen.getByText('اشتراک پرو')).toBeInTheDocument();
    expect(screen.getByText('پیام اطلاع‌رسانی نوبت')).toBeInTheDocument();
    expect(screen.getByText('تا ۳۰ آذر ۱۴۰۵')).toBeInTheDocument();
    expect(screen.getByText('از ۱ دی ۱۴۰۵')).toBeInTheDocument();
    expect(screen.getByText('همهٔ امکانات پرو، همراه با ۲۰۰ هزار تومان شارژ رایگان پیامک')).toBeInTheDocument();
    expect(screen.getByText('ادامه با خرید اشتراک')).toBeInTheDocument();
    expect(screen.queryByText(/۲٬۰۰۰٬۰۰۰/)).not.toBeInTheDocument();
    expect(screen.queryByText(/اشتراک رایگان|رایگان است/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'فعال‌سازی اشتراک' }));
    expect(onActivate).toHaveBeenCalledTimes(1);
  });

  test('a longer plan is named by its length', () => {
    expect(planPrice({ months: 3, amount: 5000000 })).toBe('۵٬۰۰۰٬۰۰۰ تومان برای ۳ ماه');
  });

  test('outside the free period the button asks for the subscription', () => {
    render(<PlusIntroView data={intro({ promo_until: null })} onActivate={() => {}} />);
    expect(screen.getByRole('button', { name: 'دریافت اشتراک پرو' })).toBeInTheDocument();
  });

  test('while activating the button is busy and cannot be tapped again', () => {
    const onActivate = jest.fn();
    render(<PlusIntroView data={intro()} onActivate={onActivate} busy />);
    const button = screen.getByRole('button');
    expect(button).toBeDisabled();
    fireEvent.click(button);
    expect(onActivate).not.toHaveBeenCalled();
  });
});

describe('SMS gift credit under the SMS feature', () => {
  test('with a known figure: spent of the credit, and what is left', () => {
    render(<SmsCreditUsage used={46500} />);
    expect(screen.getByText('۴۶٬۵۰۰ از ۲۰۰٬۰۰۰ تومان مصرف شده')).toBeInTheDocument();
    expect(screen.getByText('۱۵۳٬۵۰۰ تومان مانده')).toBeInTheDocument();
  });

  test('without a figure it only names the credit, never a made-up usage', () => {
    render(<SmsCreditUsage used={null} />);
    expect(screen.getByText('۲۰۰٬۰۰۰ تومان')).toBeInTheDocument();
    expect(screen.queryByText(/مصرف شده/)).not.toBeInTheDocument();
  });

  test('the subscription page shows it under the SMS feature only', () => {
    render(<PlusSubscriptionView data={{ ...data(), sms_used_toman: 1000 }} now={now} />);
    expect(screen.getByText('۱٬۰۰۰ از ۲۰۰٬۰۰۰ تومان مصرف شده')).toBeInTheDocument();
  });
});

describe('ProGiftInvoice (gift period)', () => {
  test('before activation: what is included, a zero total, the gift line, and a button that activates', () => {
    const onActivate = jest.fn();
    render(<ProGiftInvoice until={1797885000} done={false} busy={false} onActivate={onActivate} onDone={() => {}} />);
    expect(screen.getByText('۳۰ آذر ۱۴۰۵')).toBeInTheDocument();
    expect(screen.queryByText(/یلدا/)).not.toBeInTheDocument();
    expect(screen.getByText(/اشتراک پرو هدیهٔ ما به شماست/)).toBeInTheDocument();
    expect(screen.getByText('۲۰۰ هزار تومان شارژ پیامک')).toBeInTheDocument();
    // the date is on the card only, not repeated in the note
    expect(screen.getAllByText(/۳۰ آذر ۱۴۰۵/).length).toBe(1);
    fireEvent.click(screen.getByRole('button', { name: 'دریافت هدیه' }));
    expect(onActivate).toHaveBeenCalledTimes(1);
  });

  test('after activation it confirms and only closes', () => {
    const onDone = jest.fn();
    render(<ProGiftInvoice until={1797885000} done busy={false} onActivate={() => {}} onDone={onDone} />);
    expect(screen.getByText(/اشتراک پرو شما فعال شد/)).toBeInTheDocument();
    // the SMS credit was already shown before activation; it is not repeated here
    expect(screen.queryByText(/شارژ پیامک/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'دریافت هدیه' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'باشه' }));
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});
