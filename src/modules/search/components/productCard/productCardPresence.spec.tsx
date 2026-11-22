import ProductCard from '.plasmic/ProductCard';
import { __resetDoctorPresenceCache } from '@/modules/search/hooks/useDoctorPresence';
import { render, waitFor } from '@testing-library/react';
import React from 'react';

let mockQuery: Record<string, unknown> = {};
jest.mock('next/router', () => ({ useRouter: () => ({ query: mockQuery }) }));

/**
 * تستِ سرتاسری روی **خودِ کارتِ Plasmic** — نه یک mock. هدف این است که اگر مارکاپِ کارت با
 * `plasmic-sync` عوض شد و گرهِ `top_title` جای دیگری رفت، همین تست قرمز شود؛ چیزی که با اسکریپتِ
 * تزریقیِ قبلی ممکن نبود (کدش در repo نبود، پس هیچ CIای نمی‌توانست بشکند).
 */

const actionButtons = [
  {
    title: 'ویزیت آنلاین',
    top_title: 'پاسخ: کمتر از یک ساعت',
    url: 'https://www.paziresh24.com/dr/dr-ali-rezaei/',
  },
];

function mockFetch(payload: unknown) {
  const fn = jest.fn().mockResolvedValue({ ok: true, json: async () => payload });
  (global as unknown as { fetch: unknown }).fetch = fn;
  return fn;
}

beforeEach(() => {
  mockQuery = {};
  __resetDoctorPresenceCache();
  // jsdom `matchMedia` ندارد و ورینتِ صفحه‌نمایشِ Plasmic بدونِ آن می‌افتد.
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => false,
      onchange: null,
    }),
  });
});

describe('ProductCard + حضورِ پزشک', () => {
  it('slug روی ریشه‌ی کارت به‌عنوانِ قراردادِ پایدار می‌نشیند', async () => {
    mockFetch([]);
    const { container } = render(<ProductCard slug="dr-ali-rezaei" title="دکتر علی رضایی" actionButtons={actionButtons} />);

    await waitFor(() => expect(container.querySelector('[data-doctor-slug="dr-ali-rezaei"]')).not.toBeNull());
  });

  it('Mohammad 2026-11-20: today\'s card shows «اولین نوبت: …» from the search time instead of «پاسخ: …»; no presence request', async () => {
    const fetchMock = mockFetch([{ slug: 'dr-ali-rezaei', online: false, last_seen: '۳۷ دقیقه پیش آنلاین بوده' }]);
    const { container } = render(
      <ProductCard slug="dr-ali-rezaei" title="دکتر علی رضایی" actionButtons={actionButtons} consultFreeturn={Date.now() / 1000 + 50 * 60} />,
    );
    await waitFor(() => expect(container.textContent).toContain('نوبت: تا ۱ ساعت دیگر'));
    expect(container.textContent).not.toContain('پاسخ:');
    await new Promise(r => setTimeout(r, 600)); // past the presence batch window
    expect(container.textContent).not.toContain('۳۷ دقیقه پیش');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('within 15 minutes: the green «آماده شروع ویزیت»; no time: search\'s own value under «اولین نوبت»', async () => {
    mockFetch([]);
    const { container } = render(
      <>
        <ProductCard slug="a" title="الف" actionButtons={actionButtons} consultFreeturn={Date.now() / 1000 + 5 * 60} />
        <ProductCard slug="b" title="ب" actionButtons={actionButtons} />
      </>,
    );
    await waitFor(() => expect(container.textContent).toContain('آماده شروع ویزیت'));
    expect(container.textContent).toContain('نوبت: کمتر از یک ساعت');
    expect(container.textContent).not.toContain('پاسخ:');
  });

  it('نبودنِ سرویس کارت را خراب نمی‌کند', async () => {
    (global as unknown as { fetch: unknown }).fetch = jest.fn().mockRejectedValue(new Error('offline'));

    const { container } = render(<ProductCard slug="dr-ali-rezaei" title="دکتر علی رضایی" actionButtons={actionButtons} />);

    await waitFor(() => expect(container.querySelector('[data-doctor-slug]')).not.toBeNull());
    expect(container.textContent).toContain('دکتر علی رضایی');
  });
  it('فیلترِ «نوبت حضوری»: کارت حضورِ آنلاینِ پزشک را نمی‌گیرد و نشان نمی‌دهد', async () => {
    mockQuery = { turn_type: 'non-consult' };
    const fetchMock = mockFetch([{ slug: 'dr-ali-rezaei', online: true, last_seen: '۳۷ دقیقه پیش آنلاین بوده' }]);
    const inPersonButtons = [{ title: 'نوبت‌دهی', top_title: 'اولین نوبت: فردا', url: 'https://www.paziresh24.com/dr/dr-ali-rezaei/' }];

    const { container } = render(<ProductCard slug="dr-ali-rezaei" title="دکتر علی رضایی" actionButtons={inPersonButtons} />);

    await waitFor(() => expect(container.querySelector('[data-doctor-slug="dr-ali-rezaei"]')).not.toBeNull());
    // past the presence batch window (BATCH_WINDOW_MS = 300) so a request would have gone out
    await new Promise(r => setTimeout(r, 600));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(container.textContent).not.toContain('۳۷ دقیقه پیش');
  });
});
