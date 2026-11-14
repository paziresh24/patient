import { fireEvent, render, screen } from '@testing-library/react';
import { PlusIntroView, PlusSubscriptionView, ProGiftInvoice, SmsCreditUsage, planPrice } from './PlusSubscriptionPanel';
import type { MyPlusSubscription } from '../../../../lib/plus/plusClient';

// the Lottie player needs a canvas, which jsdom has not
jest.mock('./GiftBoxAnimation', () => ({ GiftBoxAnimation: () => null, preloadGiftBox: () => Promise.resolve() }));
jest.mock('./PartyPopperAnimation', () => ({ PartyPopperAnimation: () => null, preloadPartyPopper: () => Promise.resolve() }));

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

test('a free subscription: until when and the days left in one line, no price rows, no extra notes', () => {
  render(<PlusSubscriptionView data={data()} now={now} />);
  expect(screen.getByText('پرو فعال است')).toBeInTheDocument();
  expect(screen.getByText(/تا ۳۰ آذر ۱۴۰۵/)).toHaveTextContent('۴۳ روز مانده');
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
  const features = [{ title: 'گزارش‌های پیشرفته', description: 'آمار نوبت‌ها در یک نگاه' }];
  const { rerender } = render(<PlusSubscriptionView data={data({}, features)} now={now} />);
  expect(screen.getByText('گزارش‌های پیشرفته')).toBeInTheDocument();
  expect(screen.getByText('آمار نوبت‌ها در یک نگاه')).toBeInTheDocument();
  rerender(<PlusSubscriptionView data={data({}, [])} now={now} />);
  expect(screen.queryByText('امکانات پرو')).not.toBeInTheDocument();
});

test('at the bottom, «سؤالی دربارهٔ پرو دارید؟» opens the chat with Pro\'s owner', () => {
  const onAsk = jest.fn();
  const { rerender } = render(<PlusSubscriptionView data={data()} now={now} onAsk={onAsk} />);
  fireEvent.click(screen.getByRole('button', { name: 'سؤالی دربارهٔ پرو دارید؟' }));
  expect(onAsk).toHaveBeenCalledTimes(1);
  rerender(<PlusSubscriptionView data={data()} now={now} />);
  expect(screen.queryByText('سؤالی دربارهٔ پرو دارید؟')).not.toBeInTheDocument();
});

test('the SMS row says how many automatic SMS are on and opens their settings', () => {
  const onOpenSms = jest.fn();
  const { rerender } = render(<PlusSubscriptionView data={data()} now={now} smsOn={3} onOpenSms={onOpenSms} />);
  fireEvent.click(screen.getByRole('button', { name: /پیام اطلاع‌رسانی نوبت/ }));
  expect(onOpenSms).toHaveBeenCalledTimes(1);
  expect(screen.getByText('۳ پیامک روشن')).toBeInTheDocument();
  rerender(<PlusSubscriptionView data={data()} now={now} smsOn={0} onOpenSms={onOpenSms} />);
  expect(screen.getByText('خاموش')).toBeInTheDocument();
  // unknown: no made-up state
  rerender(<PlusSubscriptionView data={data()} now={now} smsOn={null} onOpenSms={onOpenSms} />);
  expect(screen.queryByText('خاموش')).not.toBeInTheDocument();
  expect(screen.queryByText(/پیامک روشن/)).not.toBeInTheDocument();
});

test('the SMS credit sits inside the appointment SMS feature: the gift amount alone without a figure, what is left once known', () => {
  const open = () => {};
  const { rerender } = render(<PlusSubscriptionView data={data()} now={now} onOpenSms={open} />);
  const row = screen.getByRole('button', { name: /پیام اطلاع‌رسانی نوبت/ });
  expect(row).toHaveTextContent('ارسال پیامک برای نوبت');
  expect(row).toHaveTextContent('۲۰۰٬۰۰۰ تومان از ۲۰۰٬۰۰۰ تومان اعتبار');
  rerender(<PlusSubscriptionView data={{ ...data(), sms_used_toman: 46500 }} now={now} onOpenSms={open} />);
  expect(screen.getByRole('button', { name: /پیام اطلاع‌رسانی نوبت/ })).toHaveTextContent(
    '۱۵۳٬۵۰۰ تومان از ۲۰۰٬۰۰۰ تومان اعتبار',
  );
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
    // the page's other button is the Pro badge at the top
    const button = screen.getAllByRole('button').find(b => b.getAttribute('aria-label') !== 'پرو') as HTMLElement;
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
    expect(screen.getByText(/از ۲۰۰٬۰۰۰ تومان اعتبار/)).toBeInTheDocument();
    expect(screen.getByText('۱۹۹٬۰۰۰ تومان')).toBeInTheDocument();
  });
});

describe('ProGiftInvoice (gift period)', () => {
  test('before activation: what is included, a zero total, the gift line, and a button that activates', () => {
    const onActivate = jest.fn();
    render(<ProGiftInvoice until={1797885000} done={false} busy={false} onActivate={onActivate} onDone={() => {}} />);
    expect(screen.queryByText(/یلدا/)).not.toBeInTheDocument();
    expect(screen.getByText('تا ۳۰ آذر همهٔ امکانات پرو در اختیار شماست')).toBeInTheDocument();
    expect(screen.getByText('اشتراک پرو')).toBeInTheDocument();
    expect(screen.getByText('به‌زودی با ده‌ها امکان حرفه‌ای تازه')).toBeInTheDocument();
    expect(screen.getByText('۲۰۰ هزار تومان اعتبار پیامک')).toBeInTheDocument();
    // two gifts, each on its own numbered row
    expect(screen.getByText('پرو را رایگان امتحان کنید')).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    // the end date is said once, in the subtitle
    expect(screen.getAllByText(/۳۰ آذر/).length).toBe(1);
    fireEvent.click(screen.getByRole('button', { name: 'دریافت هدیه' }));
    expect(onActivate).toHaveBeenCalledTimes(1);
  });

  test('after activation it confirms and only closes', () => {
    const onDone = jest.fn();
    render(<ProGiftInvoice until={1797885000} done busy={false} onActivate={() => {}} onDone={onDone} />);
    expect(screen.getByText('پرو برای شما فعال شد')).toBeInTheDocument();
    // the end date of Pro and the SMS credit that came with it
    expect(screen.getByText(/اشتراک شما تا ۳۰ آذر ۱۴۰۵ فعال است/)).toBeInTheDocument();
    expect(screen.queryByText(/اعتبار پیامک/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'دریافت هدیه' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'متوجه شدم' }));
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});
