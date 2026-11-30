/** @jest-environment jsdom */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import {
  cancelMoneyText,
  oneDoctorTitle,
  receiptBookingId,
  ReceiptCancelSheet,
  ReceiptRedesign,
  receiptShareText,
  redesignCancelPolicy,
  useReceiptCancelInfo,
  visitParts,
} from './receiptRedesign';
import { readReceiptDesign, sampleVisitPrice } from './visitPricePreview';

// jsdom has no matchMedia (useShare → useWebView asks it)
if (!window.matchMedia)
  (window as any).matchMedia = () => ({
    matches: false,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  });

jest.mock('html2canvas', () => ({
  __esModule: true,
  default: jest.fn(async () => ({ toBlob: (cb: (b: Blob | null) => void) => cb(null) })),
}));
jest.mock('@/modules/receipt/components/GoogleCalendarAddEvent/GoogleCalendarAddEventButton', () => ({
  // today's add-to-calendar button (GrowthBook-gated in the app): here a marker that carries what it was given
  GoogleCalendarAddEventButton: (p: any) =>
    require('react').createElement('span', { 'data-testid': 'calendar-add', 'data-book-id': p.bookId, 'data-center-id': p.centerId }),
}));

const pick = (place: string) => {
  for (let i = 0; i < 2000; i++) {
    const s = 'dr-' + i;
    if (sampleVisitPrice(s)?.places[0] === place) return s;
  }
  throw new Error('no sample');
};
const HOUR = 3600_000;
const NOW = Date.UTC(2026, 10, 11, 8, 0);
const turn = (slug: string, visitMs: number) => ({
  book_id: 'b1',
  book_time: Math.floor(visitMs / 1000),
  book_time_string: 'x',
  reference_code: '14061264',
  doctor: { slug, display_name: 'دکتر دکتر طهورا داستانی' },
  center: { name: 'مطب', display_number: '0869', address: 'آدرس' },
  patient: { name: 'علی', family: 'رضایی' },
  services: [{ title: 'ویزیت' }],
});

beforeEach(() => {
  window.localStorage.clear();
  window.localStorage.setItem('visit_price_preview', 'on');
  window.history.replaceState(null, '', '/');
});

test('design is today unless picked; the pick is kept; 0 goes back', () => {
  expect(readReceiptDesign()).toBe('today');
  window.history.replaceState(null, '', '/?receipt_design=mine');
  expect(readReceiptDesign()).toBe('mine');
  window.history.replaceState(null, '', '/');
  expect(readReceiptDesign()).toBe('mine');
  window.history.replaceState(null, '', '/?receipt_design=0');
  expect(readReceiptDesign()).toBe('today');
  window.history.replaceState(null, '', '/?receipt_design=evil');
  expect(readReceiptDesign()).toBe('today');
});

test('one «دکتر»', () => {
  expect(oneDoctorTitle('دکتر دکتر طهورا داستانی')).toBe('دکتر طهورا داستانی');
  expect(oneDoctorTitle('دکتر علی')).toBe('دکتر علی');
});

test('gemini: online paid, free cancel open → deadline, nothing to pay in the office', async () => {
  render(<ReceiptRedesign design="gemini" turnData={turn(pick('online'), NOW + 30 * HOUR)} centerId="1" nowMs={NOW} />);
  expect(await screen.findByText('در مطب چیزی برای ویزیت پرداخت نمی‌کنید.')).toBeTruthy();
  expect(screen.getByText('در مطب پرداخت جداگانه‌ای برای حق ویزیت داشتید؟')).toBeTruthy();
  expect(screen.queryByText('مهلت گذشته')).toBeNull();
});

test('gemini: deadline passed → says so, never the refund promise', async () => {
  render(<ReceiptRedesign design="gemini" turnData={turn(pick('online'), NOW + 1 * HOUR)} centerId="1" nowMs={NOW} />);
  expect(await screen.findByText('مهلت گذشته')).toBeTruthy();
  expect(screen.queryByText(/لغو کنید، کل پولتان برمی‌گردد/)).toBeNull();
});

test('mine: online paid → when/where card with call and route, paid amount, ۰ in the office, the cancel deadline, the code', async () => {
  render(<ReceiptRedesign design="mine" turnData={turn(pick('online'), NOW + 30 * HOUR)} centerId="1" nowMs={NOW} />);
  expect(await screen.findByText('حق ویزیت')).toBeTruthy();
  expect(screen.getByTestId('receipt-pay-note').textContent).toBe('حق ویزیت پرداخت شده، در مطب هزینه‌ای بابت آن نمی‌پردازید');
  expect(screen.getByText('زمان نوبت اعلام شده، برای حضور در مرکز درمانی بوده و با زمان ویزیت تفاوت دارد.')).toBeTruthy();
  expect(screen.getByText('خدمت')).toBeTruthy();
  expect(screen.queryByText('لینک قبض نوبت')).toBeNull();
  expect(screen.getByTestId('receipt-share').textContent).toBe('اشتراک‌گذاری قبض');
  expect(screen.getByTestId('receipt-download').getAttribute('aria-label')).toBe('دانلود قبض');
  expect(screen.queryByText('کپی لینک قبض')).toBeNull();
  expect(screen.queryByText('دانلود رسید')).toBeNull();
  expect(screen.queryByText('نوبت‌های من')).toBeNull();
  expect(screen.queryByText('صفحه اصلی')).toBeNull();
  expect(screen.queryByTestId('receipt-actions')).toBeNull();
  fireEvent.click(screen.getByTestId('receipt-patient'));
  expect(screen.getByText('نام مراجعه‌کننده')).toBeTruthy();
  expect(screen.getByTestId('receipt-free-cancel').textContent).toMatch(/مهلت لغو با بازگشت کامل وجه\s*تا /);
  expect(screen.getByText('تماس با مطب').closest('a')?.getAttribute('href')).toBe('tel:0869');
  expect(screen.getByText('مسیریابی').closest('a')?.getAttribute('href')).toMatch(/^https:\/\/maps\.google\.com\/\?q=/);
  expect(screen.getByText('14061264')).toBeTruthy();
  expect(screen.queryByText('نام پزشک')).toBeNull();
});

test('mine: deadline passed → no cancel line, never the refund promise', async () => {
  render(<ReceiptRedesign design="mine" turnData={turn(pick('online'), NOW + 1 * HOUR)} centerId="1" nowMs={NOW} />);
  await screen.findByText('حق ویزیت');
  expect(screen.queryByTestId('receipt-free-cancel')).toBeNull();
  expect(screen.queryByText(/کل پولتان برمی‌گردد/)).toBeNull();
});

test('mine: a centre with coordinates routes on Neshan', async () => {
  const t = { ...turn(pick('online'), NOW + 30 * HOUR), center: { name: 'مطب', address: 'آدرس', location: { lat: '35.7', lon: '51.4' } } };
  render(<ReceiptRedesign design="mine" turnData={t} centerId="1" nowMs={NOW} />);
  expect((await screen.findByText('مسیریابی')).closest('a')?.getAttribute('href')).toBe('https://nshn.ir/?lat=35.7&lng=51.4');
});

test('gemini: office paid → amount to pay in the office, no refund deadline', async () => {
  render(<ReceiptRedesign design="gemini" turnData={turn(pick('office'), NOW + 30 * HOUR)} centerId="1" nowMs={NOW} />);
  expect(await screen.findByText(/پرداخت در مطب، روز ویزیت/)).toBeTruthy();
  expect(screen.queryByText(/مهلت لغو/)).toBeNull();
});

test('mine: office paid → the amount to pay in the office, no «۰», no cancel line, no report', async () => {
  render(<ReceiptRedesign design="mine" turnData={turn(pick('office'), NOW + 30 * HOUR)} centerId="1" nowMs={NOW} />);
  await screen.findByTestId('receipt-pay-note');
  expect(screen.getByTestId('receipt-pay-note').textContent).toBe('حق ویزیت روز مراجعه در مطب پرداخت می‌شود');
  expect(screen.queryByTestId('receipt-free-cancel')).toBeNull();
});

test('mine: the doctor (one «دکتر») and the status sit in the ticket; past visit says «گذشته»', async () => {
  const doctor = { name: 'دکتر دکتر طهورا داستانی', expertise: 'متخصص زنان' };
  const { unmount } = render(
    <ReceiptRedesign
      design="mine"
      turnData={turn(pick('online'), NOW + 30 * HOUR)}
      centerId="1"
      nowMs={NOW}
      justBooked
      doctor={doctor}
      statusText="x"
    />,
  );
  expect(await screen.findByText('دکتر طهورا داستانی')).toBeTruthy();
  expect(screen.getByTestId('receipt-status').textContent).toBe('نوبت شما ثبت شد');
  unmount();
  render(
    <ReceiptRedesign
      design="mine"
      turnData={turn(pick('online'), NOW - 2 * HOUR)}
      centerId="1"
      nowMs={NOW}
      doctor={doctor}
      statusText="x"
    />,
  );
  expect((await screen.findByTestId('receipt-status')).textContent).toBe('زمان این نوبت گذشته است');
});

test("mine: cancel calls the page's own handler; no cancel once the visit passed", async () => {
  const actions = { onCancel: jest.fn(), onDownload: jest.fn(), onMyTurns: jest.fn(), onHome: jest.fn() };
  const { unmount } = render(
    <ReceiptRedesign design="mine" turnData={turn(pick('online'), NOW + 30 * HOUR)} centerId="1" nowMs={NOW} actions={actions} />,
  );
  fireEvent.click(await screen.findByTestId('receipt-cancel'));
  expect(actions.onCancel).toHaveBeenCalledTimes(1);
  unmount();
  render(<ReceiptRedesign design="mine" turnData={turn(pick('online'), NOW - 2 * HOUR)} centerId="1" nowMs={NOW} actions={actions} />);
  await screen.findByTestId('receipt-ticket');
  expect(screen.queryByTestId('receipt-cancel')).toBeNull();
});

describe('mine: «اشتراک‌گذاری قبض» opens our own sheet', () => {
  const realShare = (navigator as any).share;
  afterEach(() => {
    (navigator as any).share = realShare;
    jest.restoreAllMocks();
  });
  const props = (extra: any = {}) => ({
    design: 'mine' as const,
    turnData: turn(pick('online'), NOW + 30 * HOUR),
    centerId: '1',
    bookId: 'b1',
    nowMs: NOW,
    doctor: { name: 'دکتر دکتر طهورا داستانی' },
    ...extra,
  });

  it('builds the short link silently and offers copy, messengers and SMS with that link and the message', async () => {
    const onBuild = jest.fn().mockResolvedValue('https://p24.ir/r/abc');
    render(<ReceiptRedesign {...props({ receiptLink: { status: 'idle' }, onBuildReceiptLink: onBuild })} />);
    fireEvent.click(await screen.findByTestId('receipt-share'));
    expect(await screen.findByTestId('receipt-share-sheet')).toBeTruthy();
    expect(onBuild).toHaveBeenCalledWith({ silent: true });
    await waitFor(() => expect(screen.getByTestId('receipt-share-telegram').tagName).toBe('A'));
    const tg = screen.getByTestId('receipt-share-telegram').getAttribute('href')!;
    expect(tg.startsWith('https://t.me/share/url?url=https%3A%2F%2Fp24.ir%2Fr%2Fabc&text=')).toBe(true);
    expect(decodeURIComponent(tg.split('&text=')[1])).toMatch(/^نوبت دکتر طهورا داستانی\n/);
    expect(screen.getByTestId('receipt-share-whatsapp').getAttribute('href')).toMatch(
      /^https:\/\/api\.whatsapp\.com\/send\?text=.*https%3A%2F%2Fp24\.ir%2Fr%2Fabc$/,
    );
    expect(screen.getByTestId('receipt-share-sms').getAttribute('href')).toMatch(/^sms:\?&body=/);
  });

  it("another receipt on the same page never shares the previous receipt's link", async () => {
    const onBuild = jest.fn().mockResolvedValueOnce('https://p24.ir/r/OLD').mockResolvedValueOnce('https://p24.ir/r/NEW');
    const a = turn(pick('online'), NOW + 30 * HOUR);
    const b = { ...turn(pick('online'), NOW + 50 * HOUR), book_id: 'b2', reference_code: 'NEWCODE' };
    const { rerender } = render(
      <ReceiptRedesign {...props({ turnData: a, receiptLink: { status: 'idle' }, onBuildReceiptLink: onBuild })} />,
    );
    fireEvent.click(await screen.findByTestId('receipt-share'));
    await waitFor(() => expect(screen.getByTestId('receipt-share-telegram').getAttribute('href')).toMatch(/r%2FOLD/));
    rerender(<ReceiptRedesign {...props({ turnData: b, bookId: 'b2', receiptLink: { status: 'idle' }, onBuildReceiptLink: onBuild })} />);
    fireEvent.click(await screen.findByTestId('receipt-share'));
    await waitFor(() => expect(screen.getByTestId('receipt-share-telegram').getAttribute('href')).toMatch(/r%2FNEW/));
    expect(onBuild).toHaveBeenCalledTimes(2);
  });

  it('a link already built is used as is; copying shows «کپی شد»', async () => {
    const onBuild = jest.fn();
    const writeText = jest.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    render(<ReceiptRedesign {...props({ receiptLink: { status: 'ready', url: 'https://p24.ir/r/x' }, onBuildReceiptLink: onBuild })} />);
    fireEvent.click(await screen.findByTestId('receipt-share'));
    fireEvent.click(await screen.findByTestId('receipt-share-copy'));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('https://p24.ir/r/x'));
    await waitFor(() => expect(screen.getByTestId('receipt-share-copy').textContent).toBe('کپی شد'));
    // «کپی لینک» is the first action (rightmost in RTL)
    expect(screen.getByTestId('receipt-share-copy').parentElement!.firstElementChild).toBe(screen.getByTestId('receipt-share-copy'));
    expect(onBuild).not.toHaveBeenCalled();
  });

  it('no link could be built → the sheet says so, nothing to send, and «تلاش دوباره» tries again', async () => {
    const onBuild = jest.fn().mockResolvedValueOnce(undefined).mockResolvedValueOnce('https://p24.ir/r/ok');
    render(<ReceiptRedesign {...props({ onBuildReceiptLink: onBuild })} />);
    fireEvent.click(await screen.findByTestId('receipt-share'));
    expect((await screen.findByTestId('receipt-share-link-error')).textContent).toMatch(/^لینک قبض ساخته نشد\./);
    expect(screen.queryByTestId('receipt-share-telegram')).toBeNull();
    fireEvent.click(screen.getByText('تلاش دوباره'));
    await waitFor(() => expect(screen.getByTestId('receipt-share-telegram').getAttribute('href')).toMatch(/p24\.ir%2Fr%2Fok/));
  });

  it("«بیشتر» (only where the phone has its own sheet) is the profile's share: title, text, link", async () => {
    const share = jest.fn().mockResolvedValue(undefined);
    (navigator as any).share = share;
    render(<ReceiptRedesign {...props({ receiptLink: { status: 'ready', url: 'https://p24.ir/r/x' } })} />);
    fireEvent.click(await screen.findByTestId('receipt-share'));
    fireEvent.click(await screen.findByTestId('receipt-share-more'));
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    expect(share.mock.calls[0][0]).toMatchObject({ title: 'قبض نوبت پذیرش۲۴', url: 'https://p24.ir/r/x' });
  });

  it('desktop without a share sheet: no «بیشتر»', async () => {
    (navigator as any).share = undefined;
    render(<ReceiptRedesign {...props({ receiptLink: { status: 'ready', url: 'https://p24.ir/r/x' } })} />);
    fireEvent.click(await screen.findByTestId('receipt-share'));
    await screen.findByTestId('receipt-share-sheet');
    expect(screen.queryByTestId('receipt-share-more')).toBeNull();
  });
});

test("mine, opened from a receipt link: «این نوبت», never «ثبت شد»; cancelling stays (the SMS link is the patient's own)", async () => {
  const actions = { onCancel: jest.fn() };
  const { unmount } = render(
    <ReceiptRedesign
      design="mine"
      turnData={turn(pick('online'), NOW + 72 * HOUR)}
      centerId="1"
      nowMs={NOW}
      statusText="x"
      actions={actions}
      viewer="link"
      justBooked
    />,
  );
  expect((await screen.findByTestId('receipt-status')).textContent).toBe('۳ روز تا این نوبت');
  expect(screen.getByTestId('receipt-cancel')).toBeTruthy();
  unmount();
  render(
    <ReceiptRedesign
      design="mine"
      turnData={turn(pick('online'), NOW + 0.5 * HOUR)}
      centerId="1"
      nowMs={NOW}
      statusText="x"
      viewer="link"
    />,
  );
  expect((await screen.findByTestId('receipt-status')).textContent).toBe('۳۰ دقیقه تا این نوبت');
  expect(screen.getByTestId('receipt-report')).toBeTruthy();
});

test('mine: no money line under «لغو نوبت» — the cancel sheet tells it', async () => {
  render(
    <ReceiptRedesign
      design="mine"
      turnData={turn(pick('online'), NOW + 30 * HOUR)}
      centerId="1"
      nowMs={NOW}
      actions={{ onCancel: jest.fn() }}
    />,
  );
  await screen.findByTestId('receipt-cancel');
  expect(screen.queryByTestId('receipt-cancel-refund')).toBeNull();
});

describe('the cancel sheet: one question, one sentence about the money, two buttons', () => {
  const Sheet = ({ slug, visitMs, refundable }: { slug: string; visitMs: number; refundable?: boolean }) => {
    const info = useReceiptCancelInfo({ ...turn(slug, visitMs) }, NOW);
    return (
      <ReceiptCancelSheet
        info={info}
        policy={refundable === undefined ? undefined : { isPaid: true, refundable }}
        onConfirm={confirm}
        onClose={close}
      />
    );
  };
  const confirm = jest.fn();
  const close = jest.fn();
  it('inside the refund window: the whole amount comes back', async () => {
    render(<Sheet slug={pick('online')} visitMs={NOW + 30 * HOUR} />);
    expect((await screen.findByTestId('receipt-cancel-money')).textContent).toMatch(/^[۰-۹٬]+ تومان به حساب شما برمی‌گردد$/);
    expect(screen.getByTestId('receipt-cancel-money-sub').textContent).toBe('زمان واریز به بانک شما بستگی دارد.');
    expect(screen.getByText('این نوبت لغو شود؟')).toBeTruthy();
    expect(screen.getByTestId('receipt-cancel-visit').textContent).toMatch(/^دکتر طهورا داستانی/);
    expect(screen.getByTestId('receipt-cancel-confirm').textContent).toBe('بله، لغو شود');
    expect(screen.getByTestId('receipt-cancel-keep').textContent).toBe('نوبت بماند');
    fireEvent.click(screen.getByTestId('receipt-cancel-confirm'));
    fireEvent.click(screen.getByTestId('receipt-cancel-keep'));
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(close).toHaveBeenCalledTimes(1);
  });
  it('past the window: says the money does not come back', async () => {
    render(<Sheet slug={pick('online')} visitMs={NOW + 2 * HOUR} />);
    expect((await screen.findByTestId('receipt-cancel-money')).textContent).toMatch(/^مبلغ پرداختی \([۰-۹٬]+ تومان\) قابل بازگشت نیست$/);
    expect(screen.getByTestId('receipt-cancel-money-sub').textContent).toBe('مهلت لغو با بازگشت وجه به پایان رسیده است.');
    expect(screen.getByTestId('receipt-cancel-confirm').textContent).toBe('بله، لغو شود');
  });
  it("the page's own cancellation policy wins over the preview deadline", async () => {
    render(<Sheet slug={pick('online')} visitMs={NOW + 30 * HOUR} refundable={false} />);
    expect((await screen.findByTestId('receipt-cancel-money')).textContent).toBe('مبلغ پرداختی قابل بازگشت نیست');
  });
  it('the backend policy: paid and not refundable / not paid / still loading / the choice speaks', async () => {
    const info = { office: false, amount: 250000, refundable: true, visit: null, doctor: 'دکتر الف' } as any;
    const one = (p: any) => {
      const r = render(<ReceiptCancelSheet info={info} {...p} onConfirm={confirm} onClose={close} />);
      const t = screen.queryByTestId('receipt-cancel-money')?.textContent ?? null;
      r.unmount();
      return t;
    };
    expect(one({ policy: { isPaid: true, refundable: false } })).toBe('مبلغ پرداختی قابل بازگشت نیست');
    expect(one({ policy: { isPaid: true, refundable: true } })).toBe('مبلغ پرداختی به حساب شما برمی‌گردد');
    expect(one({ policy: { isPaid: false, refundable: false } })).toBeNull();
    expect(one({ policy: 'loading' })).toBeNull();
    expect(one({ policy: { isPaid: true, refundable: true }, hideMoney: true })).toBeNull();
  });
  it('paid at the office: nothing was paid online, so no money line at all', async () => {
    render(<Sheet slug={pick('office')} visitMs={NOW + 30 * HOUR} />);
    await screen.findByTestId('receipt-cancel-sheet');
    expect(screen.queryByTestId('receipt-cancel-money')).toBeNull();
  });
});

test("mine: a service with the doctor's note shows it under the service; none, nothing", async () => {
  const { unmount } = render(
    <ReceiptRedesign
      design="mine"
      turnData={{
        ...turn(pick('online'), NOW + 30 * HOUR),
        services: [{ title: 'ویزیت', description: 'لطفاً آزمایش‌های قبلی را همراه داشته باشید.' }],
      }}
      centerId="1"
      nowMs={NOW}
    />,
  );
  expect((await screen.findByTestId('receipt-service-note')).textContent).toBe('لطفاً آزمایش‌های قبلی را همراه داشته باشید.');
  unmount();
  render(<ReceiptRedesign design="mine" turnData={turn(pick('online'), NOW + 30 * HOUR)} centerId="1" nowMs={NOW} />);
  await screen.findByTestId('receipt-ticket');
  expect(screen.queryByTestId('receipt-service-note')).toBeNull();
});

test('mine: a visit that is over or cancelled offers the same doctor again; an upcoming one does not', async () => {
  const { unmount } = render(<ReceiptRedesign design="mine" turnData={turn(pick('online'), NOW - 2 * HOUR)} centerId="1" nowMs={NOW} />);
  const a = await screen.findByTestId('receipt-rebook');
  expect(a.getAttribute('href')).toMatch(/^\/dr\/dr-\d+\/$/);
  expect(a.textContent).toBe('نوبت دوباره از دکتر طهورا داستانی');
  unmount();
  render(<ReceiptRedesign design="mine" turnData={turn(pick('online'), NOW + 30 * HOUR)} centerId="1" nowMs={NOW} />);
  await screen.findByTestId('receipt-ticket');
  expect(screen.queryByTestId('receipt-rebook')).toBeNull();
});

test('mine: sharing is a labelled neutral button, saving a quiet icon; a cancelled receipt only saves', async () => {
  const { unmount } = render(<ReceiptRedesign design="mine" turnData={turn(pick('online'), NOW + 30 * HOUR)} centerId="1" nowMs={NOW} />);
  expect((await screen.findByTestId('receipt-share')).textContent).toBe('اشتراک‌گذاری قبض');
  expect(screen.getByTestId('receipt-download').textContent).toBe('');
  unmount();
  render(
    <ReceiptRedesign design="mine" turnData={{ ...turn(pick('online'), NOW + 30 * HOUR), is_deleted: true }} centerId="1" nowMs={NOW} />,
  );
  expect((await screen.findByTestId('receipt-download')).textContent).toBe('دانلود قبض');
  expect(screen.queryByTestId('receipt-share')).toBeNull();
});

test('the share message: who, when, where and the way there', () => {
  expect(
    receiptShareText({
      doctor: 'دکتر الف',
      when: 'یکشنبه ۲۴ آبان، ساعت ۱۶:۱۵',
      center: 'مطب الف',
      address: 'خیابان ب',
      route: 'https://nshn.ir/?lat=1&lng=2',
    }),
  ).toBe('نوبت دکتر الف\nیکشنبه ۲۴ آبان، ساعت ۱۶:۱۵\nمطب الف، خیابان ب\nمسیریابی: https://nshn.ir/?lat=1&lng=2');
  expect(receiptShareText({ when: 'x' })).toBe('نوبت پذیرش۲۴\nx');
});

test('preview off → renders nothing', () => {
  window.localStorage.removeItem('visit_price_preview');
  const { container } = render(<ReceiptRedesign design="mine" turnData={turn(pick('online'), NOW + 30 * HOUR)} centerId="1" nowMs={NOW} />);
  expect(container.innerHTML).toBe('');
});

describe('receipt phases (2026-11-12)', () => {
  const { receiptPhase, statusLine, daysUntil } = jest.requireActual('./receiptRedesign');
  const H = 3_600_000;
  const now = Date.UTC(2026, 10, 12, 6, 0); // 09:30 Tehran
  it('orders the life of a booking', () => {
    expect(receiptPhase({ now, visitMs: now + 72 * H, justBooked: true })).toBe('booked');
    expect(receiptPhase({ now, visitMs: now + 72 * H })).toBe('upcoming');
    expect(receiptPhase({ now, visitMs: now + 0.5 * H })).toBe('soon');
    expect(receiptPhase({ now, visitMs: now + 0.5 * H, justBooked: true })).toBe('booked');
    expect(receiptPhase({ now, visitMs: now - H })).toBe('passed');
    expect(receiptPhase({ now, visitMs: now + 72 * H, status: 'visited' })).toBe('passed');
    expect(receiptPhase({ now, visitMs: now + 72 * H, status: 'not_visited' })).toBe('upcoming');
    expect(receiptPhase({ now, visitMs: now - H, deleted: true })).toBe('cancelled');
  });
  it('says where the visit is in plain words', () => {
    expect(daysUntil(now, now + 24 * H)).toBe(1);
    expect(statusLine('upcoming', now, now + 3 * H)).toBe('نوبت شما امروز است');
    expect(statusLine('upcoming', now, now + 24 * H)).toBe('نوبت شما فرداست');
    expect(statusLine('upcoming', now, now + 72 * H)).toBe('۳ روز تا نوبت شما');
    expect(statusLine('soon', now, now + 40 * 60_000)).toBe('۴۰ دقیقه تا نوبت شما');
    expect(statusLine('cancelled', now, now)).toBe('این نوبت لغو شده است');
  });
});

test('mine: until the page knows the user, no share, download or cancel', async () => {
  render(
    <ReceiptRedesign
      design="mine"
      turnData={turn(pick('online'), NOW + 30 * HOUR)}
      centerId="1"
      nowMs={NOW}
      actions={{ onCancel: jest.fn() }}
      ready={false}
    />,
  );
  await screen.findByTestId('receipt-ticket');
  expect(screen.queryByTestId('receipt-share')).toBeNull();
  expect(screen.queryByTestId('receipt-download')).toBeNull();
  expect(screen.queryByTestId('receipt-cancel')).toBeNull();
});

test('mine: a booking without a time does not crash and says only that it is booked', async () => {
  render(
    <ReceiptRedesign
      design="mine"
      turnData={{ ...turn(pick('online'), NOW + 30 * HOUR), book_time: undefined, book_time_string: undefined }}
      centerId="1"
      nowMs={NOW}
    />,
  );
  expect(await screen.findByTestId('receipt-ticket')).toBeTruthy();
});

describe("live rollout on Luthuli's offices: every visitor, real data only", () => {
  const { renderHook } = jest.requireActual('@testing-library/react');
  const { useReceiptRedesign } = jest.requireActual('./receiptRedesign');
  const real = (visitMs: number, extra: any = {}) => ({ ...turn('دکتر-واقعی', visitMs), ...extra });
  const mode = (t: any, on: unknown, centerId = '123') => renderHook(() => useReceiptRedesign(t, centerId, false, on)).result.current;

  beforeEach(() => window.localStorage.clear()); // a visitor without the preview

  it("an in-person receipt of an office in the rollout is live without any flag; otherwise, online visits and requests keep today's", () => {
    expect(mode(real(NOW + 30 * HOUR), true)).toBe('live');
    expect(mode(real(NOW + 30 * HOUR, { is_deleted: true }), true)).toBe('live');
    for (const off of [false, undefined, null, 'true', 1]) expect(mode(real(NOW + 30 * HOUR), off)).toBeNull();
    expect(mode(real(NOW + 30 * HOUR), true, '5532')).toBeNull();
    expect(mode(real(NOW + 30 * HOUR, { is_online_visit: true }), true)).toBeNull();
    expect(mode(real(NOW + 30 * HOUR, { is_book_request: true }), true)).toBeNull();
    expect(renderHook(() => useReceiptRedesign(real(NOW), '123', true, true)).result.current).toBeNull();
  });

  it('a browser with the sample preview on still gets the real receipt on a rolled-out office', () => {
    window.localStorage.setItem('visit_price_preview', 'on');
    window.localStorage.setItem('receipt_design', 'mine');
    expect(mode(real(NOW + 30 * HOUR), true)).toBe('live');
    expect(mode(real(NOW + 30 * HOUR, { is_deleted: true }), true)).toBe('live');
  });

  // a new-payment booking (the snapshot doctors!285 sends), as the rollout receipts are
  const V2 = { commerce_v2: { schema_version: 1, prepay: false, quote_jti: 'q', cancellation_rule: null } };
  const live = (live: any, visitMs = NOW + 30 * HOUR, extra: any = V2) =>
    render(
      <ReceiptRedesign design="mine" live={live} turnData={real(visitMs, extra)} centerId="1" nowMs={NOW} actions={{ onCancel: jest.fn() }} />,
    );

  it('paid online (policy) with the invoice amount: the amount and the reassurance; never a deadline or a sample price', async () => {
    live({ isPaid: true, paidToman: 350000 });
    expect((await screen.findByTestId('receipt-money')).textContent).toMatch(/۳۵۰٬۰۰۰/);
    expect(screen.getByTestId('receipt-pay-note').textContent).toBe('حق ویزیت پرداخت شده، در مطب هزینه‌ای بابت آن نمی‌پردازید');
    expect(screen.queryByTestId('receipt-free-cancel')).toBeNull();
  });

  it('paid in the office (live): the real amount on the «حق ویزیت» row, and the note that nothing else is due', async () => {
    live({ office: true, officeToman: 150000 });
    expect((await screen.findByTestId('receipt-office-fee')).textContent).toMatch(/۱۵۰٬۰۰۰.*پرداخت در مطب/);
    const note = screen.getByTestId('receipt-office-note').textContent ?? '';
    expect(note).toMatch(/روز مراجعه در مطب/);
    // one sentence only (owner 2026-11-22)
    expect(note).not.toMatch(/مبلغ واقعی|نیازی به پرداخت/);
    expect(screen.queryByText(/آنلاین پرداخت شد/)).toBeNull();
  });

  it('paid in the office, amount unknown (another device): no number is invented, the sentence still shows', async () => {
    live({ office: true, officeToman: null });
    expect((await screen.findByTestId('receipt-office-fee')).textContent).toBe('حق ویزیتپرداخت در مطب');
    expect(screen.getByTestId('receipt-office-note').textContent).not.toMatch(/مبلغ واقعی/);
    expect(screen.getByTestId('receipt-office-note').textContent).toBe('حق ویزیت را روز مراجعه در مطب می‌پردازید.');
  });

  it('paid online is never shown as office', async () => {
    live({ isPaid: true, paidToman: 350000, office: false });
    await screen.findByTestId('receipt-money');
    expect(screen.queryByTestId('receipt-office-fee')).toBeNull();
    expect(screen.queryByTestId('receipt-office-note')).toBeNull();
  });

  it('doctor photo: a first dead address (404) then the right one — the photo shows (the img must not stay hidden); none at all: a person icon', async () => {
    const el = (src?: string) => (
      <ReceiptRedesign design="mine" live={{ isPaid: false }} turnData={real(NOW + 30 * HOUR)} centerId="1" nowMs={NOW} doctor={{ name: 'دکتر الف', avatar: src }} actions={{ onCancel: jest.fn() }} />
    );
    const { container, rerender } = render(el('https://pic.example/api/image/1?p=thumb'));
    const img = await waitFor(() => {
      const i = container.querySelector('img[src*="/image/1"]');
      expect(i).not.toBeNull();
      return i as HTMLImageElement;
    });
    fireEvent.error(img);
    expect(screen.getAllByTestId('receipt-avatar-fallback').length).toBeGreaterThan(0);
    rerender(el('https://pic.example/api/image/3646107?p=thumb'));
    const good = container.querySelector('img[src*="/image/3646107"]') as HTMLImageElement | null;
    expect(good).not.toBeNull();
    expect(good!.style.display).not.toBe('none');
    rerender(el(undefined));
    expect(screen.getAllByTestId('receipt-avatar-fallback').length).toBeGreaterThan(0);
  });

  const RULE5 = {
    schema_version: 1,
    prepay: true,
    quote_jti: 'q',
    cancellation_rule: [
      { until_hours_before: 5, refund_percent: 100 },
      { until_hours_before: 0, refund_percent: 0 },
    ],
  };
  const liveT = (extra: any, visitMs = NOW + 30 * HOUR, rules?: string[]) =>
    render(
      <ReceiptRedesign
        design="mine"
        baseRules={rules}
        live={{ isPaid: true, paidToman: 350000 }}
        turnData={real(visitMs, extra)}
        centerId="1"
        nowMs={NOW}
        actions={{ onCancel: jest.fn() }}
      />,
    );

  it('live with a locked rule (prepaid, full refund until 5 hours): no deadline row, the rule sits in «قوانین»', () => {
    const r = liveT({ commerce_v2: RULE5 });
    // a brand that hides its terms: no «قوانین» for this rule alone
    expect(screen.queryByTestId('receipt-rules')).toBeNull();
    r.unmount();
    liveT({ commerce_v2: RULE5 }, NOW + 30 * HOUR, ['قانون مطب']);
    expect(screen.queryByTestId('receipt-free-cancel')).toBeNull();
    fireEvent.click(screen.getByTestId('receipt-rules'));
    expect(document.body.textContent).toContain('تا ۵ ساعت قبل از زمان نوبت');
  });
  it('the rule sentence: hours and the exact time; none without a full-refund window', () => {
    const { cancelRuleText } = jest.requireActual('./receiptRedesign');
    expect(cancelRuleText(5, { day: '۲ آذر', time: '۰۵:۰۰' })).toBe(
      'اگر نوبت را تا ۵ ساعت قبل از زمان نوبت (یعنی تا ۲ آذر، ساعت ۰۵:۰۰) لغو کنید، کل مبلغ پرداختی به شما برمی‌گردد. بعد از آن، با لغو نوبت مبلغی برنمی‌گردد.',
    );
    expect(cancelRuleText(0, null)).toBeNull();
    expect(cancelRuleText(null, null)).toBeNull();
  });
  it('live without a usable locked rule (absent, null, partial tier, pay at office): no deadline row, as today', () => {
    for (const c of [
      undefined,
      null,
      true,
      { ...RULE5, prepay: false },
      { ...RULE5, schema_version: 2 },
      { ...RULE5, cancellation_rule: [{ until_hours_before: 5, refund_percent: 50 }] },
    ]) {
      const { unmount } = liveT({ commerce_v2: c });
      expect(screen.queryByTestId('receipt-free-cancel')).toBeNull();
      unmount();
    }
  });
  it("cancel sheet: today's backend policy decides the money sentence, even with a locked rule", () => {
    const { result } = renderHook(() => useReceiptCancelInfo(real(NOW + 30 * HOUR, { commerce_v2: RULE5 }), NOW, true));
    expect(cancelMoneyText(result.current, { isPaid: true, refundable: false })?.kind).toBe('lost');
    expect(cancelMoneyText(result.current, { isPaid: true, refundable: true })?.kind).toBe('refund');
  });
  it("cancel sheet without a locked rule: today's policy decides, unchanged", () => {
    const { result } = renderHook(() => useReceiptCancelInfo(real(NOW + 30 * HOUR), NOW, true));
    expect(cancelMoneyText(result.current, { isPaid: true, refundable: false })?.kind).toBe('lost');
    expect(cancelMoneyText(result.current, { isPaid: true, refundable: true })?.kind).toBe('refund');
  });

  it('live, more than an hour past the visit time but not expired: a neutral line, not «رسیده است»', () => {
    const { statusLine } = jest.requireActual('./receiptRedesign');
    expect(statusLine('soon', NOW, NOW - 2 * HOUR, 'owner')).toBe('نوبت شما ثبت شده است');
    expect(statusLine('soon', NOW, NOW - 2 * HOUR, 'link')).toBe('این نوبت ثبت شده است');
    expect(statusLine('soon', NOW, NOW - 10 * 60_000, 'owner')).toBe('زمان نوبت شما رسیده است');
  });

  it('live: patient info written out with no toggle; a cancelled booking never says «در حال بررسی»', async () => {
    const r = render(
      <ReceiptRedesign
        design="mine"
        live={{ paymentPending: true }}
        turnData={{ ...real(NOW + 30 * HOUR), is_deleted: true }}
        centerId="1"
        nowMs={NOW}
        actions={{ onCancel: jest.fn() }}
      />,
    );
    await screen.findByTestId('receipt-ticket');
    expect(screen.getByTestId('receipt-patient').tagName).toBe('DIV');
    expect(screen.queryByTestId('receipt-pay-pending')).toBeNull();
    r.unmount();
  });

  it('owner 2026-11-17: no calendar icon and no «نوبت های من» on the live receipt', async () => {
    live({ isPaid: true, paidToman: 350000 });
    await screen.findByTestId('receipt-ticket');
    expect(screen.queryByTestId('calendar-add')).toBeNull();
    expect(screen.queryByTestId('receipt-my-turns')).toBeNull();
    expect(screen.queryByText('نوبت های من')).toBeNull();
  });

  it('payment recorded but not confirmed: «وضعیت پرداخت در حال بررسی»; confirmed: the amount instead; no payment: nothing', async () => {
    let r = live({ paymentPending: true, paidToman: null });
    expect((await screen.findByTestId('receipt-pay-pending')).textContent).toContain('وضعیت پرداخت در حال بررسی');
    r.unmount();
    r = live({ isPaid: true, paidToman: 350000, paymentPending: false });
    await screen.findByTestId('receipt-ticket');
    expect(screen.queryByTestId('receipt-pay-pending')).toBeNull();
    expect(screen.getByTestId('receipt-money').textContent).toMatch(/۳۵۰٬۰۰۰/);
    r.unmount();
    live({ isPaid: false, paidToman: null, paymentPending: false });
    await screen.findByTestId('receipt-ticket');
    expect(screen.queryByTestId('receipt-pay-pending')).toBeNull();
  });

  it('not paid online, or not known yet: no money line at all (nothing claimed)', async () => {
    const { unmount } = live({ isPaid: false, paidToman: null });
    await screen.findByTestId('receipt-ticket');
    expect(screen.queryByText('حق ویزیت')).toBeNull();
    expect(screen.queryByTestId('receipt-pay-note')).toBeNull();
    unmount();
    live({});
    await screen.findByTestId('receipt-ticket');
    expect(screen.queryByText('حق ویزیت')).toBeNull();
    expect(screen.queryByTestId('receipt-pay-note')).toBeNull();
  });

  it('after the visit: «گزارش دهید» goes to /visit-fee-report with the tracking code; no support modal', async () => {
    live({ isPaid: true, paidToman: 350000 }, NOW - 2 * HOUR);
    await screen.findByTestId('receipt-ticket');
    expect(screen.queryByTestId('receipt-report')).toBeNull();
    const a = screen.getByTestId('receipt-fee-report');
    expect(a.getAttribute('href')).toMatch(/^\/visit-fee-report\/\?tracking_code=[^&]+&source=receipt/);
    expect(a.getAttribute('href')).toContain(`tracking_code=${encodeURIComponent(String(real(NOW).reference_code))}`);
  });

  it('live: the fee-report link shows from two hours before the visit (owner 2026-11-22), pay-at-office too', async () => {
    let r = live({ isPaid: true, paidToman: 350000 }, NOW + 110 * 60 * 1000);
    await screen.findByTestId('receipt-ticket');
    expect(screen.getByTestId('receipt-fee-report')).toBeTruthy();
    r.unmount();
    r = live({ isPaid: true, paidToman: 350000 }, NOW + 30 * 60 * 1000);
    await screen.findByTestId('receipt-ticket');
    expect(screen.getByTestId('receipt-fee-report')).toBeTruthy();
    r.unmount();
    r = live({ isPaid: false }, NOW + 22 * 60 * 1000);
    await screen.findByTestId('receipt-ticket');
    expect(screen.getByTestId('receipt-fee-report')).toBeTruthy();
    r.unmount();
  });

  it('live: no fee-report link more than two hours before the visit, after 90 days, or for a shared-link viewer', async () => {
    let r = live({ isPaid: true, paidToman: 350000 }, NOW + 3 * HOUR);
    await screen.findByTestId('receipt-ticket');
    expect(screen.queryByTestId('receipt-fee-report')).toBeNull();
    r.unmount();
    r = live({ isPaid: false }, NOW - 91 * 24 * HOUR);
    await screen.findByTestId('receipt-ticket');
    expect(screen.queryByTestId('receipt-fee-report')).toBeNull();
    r.unmount();
    render(
      <ReceiptRedesign
        design="mine"
        viewer="link"
        live={{ isPaid: true }}
        turnData={real(NOW - 2 * HOUR, V2)}
        centerId="1"
        nowMs={NOW}
        actions={{ onCancel: jest.fn() }}
      />,
    );
    await screen.findByTestId('receipt-ticket');
    expect(screen.queryByTestId('receipt-fee-report')).toBeNull();
  });

  it('widened to an older booking (no commerce_v2): no fee-report link and no deadline row, as before', async () => {
    live({ isPaid: true, paidToman: 350000 }, NOW - 2 * HOUR, {});
    await screen.findByTestId('receipt-ticket');
    expect(screen.queryByTestId('receipt-fee-report')).toBeNull();
    expect(screen.queryByTestId('receipt-free-cancel')).toBeNull();
  });

  it('live, not paid online: after the visit the fee-report link still shows (paid at the office)', async () => {
    live({ isPaid: false }, NOW - 2 * HOUR);
    await screen.findByTestId('receipt-ticket');
    expect(screen.getByTestId('receipt-fee-report')).toBeTruthy();
  });

  it('cancel sheet: the visit card always; the money only from the backend policy, without an amount', async () => {
    const Sheet = ({ policy }: any) => {
      const info = useReceiptCancelInfo(real(NOW + 30 * HOUR), NOW, true);
      return <ReceiptCancelSheet info={info} policy={policy} onConfirm={jest.fn()} onClose={jest.fn()} />;
    };
    const { unmount } = render(<Sheet />);
    expect((await screen.findByTestId('receipt-cancel-visit')).textContent).toMatch(/^دکتر طهورا داستانی/);
    expect(screen.queryByTestId('receipt-cancel-money')).toBeNull();
    unmount();
    render(<Sheet policy={{ isPaid: true, refundable: true }} />);
    expect((await screen.findByTestId('receipt-cancel-money')).textContent).toBe('مبلغ پرداختی به حساب شما برمی‌گردد');
  });
});

describe('live rollout: complete and correct in every state (audit 2026-11-17)', () => {
  const real = (visitMs: number, extra: any = {}) => ({
    ...turn('دکتر-واقعی', visitMs),
    patient: { name: 'علی', family: 'رضایی', national_code: '0012345678', cell: '09120000000' },
    commerce_v2: { schema_version: 1, prepay: false, quote_jti: 'q', cancellation_rule: null },
    ...extra,
  });
  const actions = () => ({ onCancel: jest.fn(), onMyTurns: jest.fn() });
  const live = (t: any, extra: any = {}) =>
    render(
      <ReceiptRedesign
        design="mine"
        live={{ isPaid: true, paidToman: 350000 }}
        turnData={t}
        centerId="77"
        bookId="b1"
        nowMs={NOW}
        statusText="x"
        actions={actions()}
        {...extra}
      />,
    );
  beforeEach(() => window.localStorage.clear());

  it("1: the cancel sheet gets the backend policy only where today's dialog speaks of money (server_id ≠ 1)", () => {
    expect(redesignCancelPolicy(1, false, { is_paid: true, refundable: false })).toBeUndefined();
    expect(redesignCancelPolicy('1', true, undefined)).toBeUndefined();
    expect(redesignCancelPolicy(2, true, undefined)).toBe('loading');
    expect(redesignCancelPolicy(2, false, undefined)).toBe('loading');
    expect(redesignCancelPolicy(2, false, { is_paid: 1, refundable: 0 })).toEqual({ isPaid: true, refundable: false });
    expect(redesignCancelPolicy(undefined, false, { is_paid: true, refundable: true })).toEqual({ isPaid: true, refundable: true });
  });

  it('2: past the visit time but not expired: still active (phone, map, cancel), like today; expired → passed', async () => {
    const { unmount } = live(real(NOW - 2 * HOUR));
    await screen.findByTestId('receipt-ticket');
    expect(screen.getByTestId('receipt-status').textContent).not.toBe('زمان این نوبت گذشته است');
    expect(screen.getByTestId('receipt-cancel')).toBeTruthy();
    expect(screen.getByText('تماس با مطب')).toBeTruthy();
    expect(screen.getByText('مسیریابی')).toBeTruthy();
    // the fee report still opens after the visit time (its own rule)
    expect(screen.getByTestId('receipt-fee-report')).toBeTruthy();
    unmount();
    live(real(NOW + 30 * HOUR, { book_status: 'expired' }));
    expect((await screen.findByTestId('receipt-status')).textContent).toBe('زمان این نوبت گذشته است');
    expect(screen.queryByTestId('receipt-cancel')).toBeNull();
  });

  it('3: no phone row (owner 2026-11-18); «تماس با مطب» dials, and two numbers open a small list', async () => {
    const { unmount } = live(real(NOW + 30 * HOUR));
    expect(screen.queryByTestId('receipt-phone')).toBeNull();
    expect((await screen.findByText('تماس با مطب')).closest('a')?.getAttribute('href')).toBe('tel:0869');
    // the number is only in the downloaded file: hidden on screen, inside the ticket, not dropped from the drawing
    const exp = screen.getByTestId('receipt-phone-export');
    expect(exp.className).toContain('hidden');
    expect(exp.getAttribute('data-export-only')).toBe('true');
    expect(exp.textContent).toBe('0869');
    expect(exp.querySelector('svg')).toBeTruthy();
    expect(screen.getByTestId('receipt-ticket').contains(exp)).toBe(true);
    expect(exp.closest('[data-share-hide]')).toBeNull();
    unmount();
    const t = real(NOW + 30 * HOUR);
    live({ ...t, center: { ...t.center, display_number: '02122334455 - 09121234567' } });
    const btn = (await screen.findByText('تماس با مطب')).closest('button')!;
    expect(screen.queryByTestId('receipt-call-list')).toBeNull();
    fireEvent.click(btn);
    const links = Array.from(screen.getByTestId('receipt-call-list').querySelectorAll('a')).map(x => x.getAttribute('href'));
    expect(links).toEqual(['tel:02122334455', 'tel:09121234567']);
  });

  it('4: live patient info starts compact and closed, opens on click, and stays inside PDF export', async () => {
    const { unmount } = live(real(NOW + 30 * HOUR));
    const ticket = await screen.findByTestId('receipt-ticket');
    const fold = screen.getByTestId('receipt-patient');
    expect(ticket.contains(fold)).toBe(true);
    expect(fold.tagName).toBe('DIV');
    const toggle = screen.getByTestId('receipt-patient-toggle');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.getByText('علی رضایی')).toBeTruthy();
    expect(screen.queryByTestId('receipt-patient-details')).toBeNull();
    const exp = screen.getByTestId('receipt-patient-export');
    expect(exp.className).toContain('hidden');
    expect(exp.getAttribute('data-export-only')).toBe('true');
    expect(ticket.contains(exp)).toBe(true);
    expect(exp.closest('[data-share-hide]')).toBeNull();
    expect(exp.textContent).toContain('0012345678');
    expect(exp.textContent).toContain('09120000000');

    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    const details = screen.getByTestId('receipt-patient-details');
    expect(details.textContent).toContain('0012345678');
    expect(details.textContent).toContain('09120000000');
    expect(screen.queryByTestId('receipt-patient-export')).toBeNull();

    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByTestId('receipt-patient-details')).toBeNull();
    unmount();

    // when neither national code nor mobile exists, no toggle chevron is rendered
    live(real(NOW + 30 * HOUR, { patient: { name: 'علی', family: 'رضایی' } }));
    await screen.findByTestId('receipt-ticket');
    expect(screen.queryByTestId('receipt-patient-toggle')).toBeNull();
    expect(screen.getByText('علی رضایی')).toBeTruthy();
  });

  it('6: the date has no year (owner 2026-11-18)', async () => {
    live(real(NOW + 30 * HOUR));
    const v = visitParts(Math.floor((NOW + 30 * HOUR) / 1000))!;
    expect((await screen.findByTestId('receipt-visit-time')).textContent).toBe(`${v.weekday} ${v.day}، ساعت ${v.time}`);
  });

  it("7: «نوبت دوباره» like today's page: the booking's own slug; the resolved one only when the booking has none", async () => {
    const t = real(NOW + 30 * HOUR, { book_status: 'expired' });
    const r = live(t, { doctorSlug: 'dr-full-slug' });
    expect((await screen.findByTestId('receipt-rebook')).getAttribute('href')).toBe(`/dr/${t.doctor.slug}/`);
    r.unmount();
    live({ ...t, doctor: { ...t.doctor, slug: '' } }, { doctorSlug: 'dr-full-slug' });
    expect((await screen.findByTestId('receipt-rebook')).getAttribute('href')).toBe('/dr/dr-full-slug/');
  });

  it('the preview keeps its own rules: time-based «passed», no phone row, patient folded outside the ticket, no year', async () => {
    window.localStorage.setItem('visit_price_preview', 'on');
    const { unmount } = render(
      <ReceiptRedesign design="mine" turnData={turn(pick('online'), NOW - 2 * HOUR)} centerId="1" nowMs={NOW} statusText="x" />,
    );
    expect((await screen.findByTestId('receipt-status')).textContent).toBe('زمان این نوبت گذشته است');
    expect(screen.queryByTestId('receipt-phone')).toBeNull();
    expect(screen.getByTestId('receipt-ticket').contains(screen.getByTestId('receipt-patient'))).toBe(false);
    expect(screen.queryByTestId('calendar-add')).toBeNull();
    unmount();
  });
});

describe('receiptBookingId (receipt opened by reference code after payment)', () => {
  const uuid = '930c3abb-e1c8-11f1-b1c0-005056978c16';
  it('a reference-code URL asks the doctor and Katibe with the booking id from the receipt data', () => {
    expect(receiptBookingId('cfccdd403be6326', { book_id: uuid, reference_code: 'cfccdd403be6326' })).toBe(uuid);
  });
  it('a booking-id URL stays the same id', () => {
    expect(receiptBookingId(uuid, { book_id: uuid })).toBe(uuid);
  });
  it('before the receipt data arrives, the URL id', () => {
    expect(receiptBookingId('cfccdd403be6326', false)).toBe('cfccdd403be6326');
    expect(receiptBookingId(undefined, undefined)).toBeUndefined();
  });
});

describe('mobileText', () => {
  const { mobileText } = jest.requireActual('./receiptRedesign');
  it('adds the leading zero only to a bare 10-digit Iranian mobile', () => {
    expect(mobileText('9101575900')).toBe('09101575900');
    expect(mobileText('09101575900')).toBe('09101575900');
    expect(mobileText('02125015015')).toBe('02125015015');
    expect(mobileText(undefined)).toBe('');
  });
});

describe('placeholder address', () => {
  it('a «-» address is not shown under the center name', async () => {
    const t = { book_time: Math.floor((Date.now() + 3 * 86400000) / 1000), center: { name: 'مرکز تست', address: '-' }, doctor: { display_name: 'دکتر الف' }, reference_code: '1234567890' };
    render(<ReceiptRedesign design="mine" turnData={t} centerId="1" live={{}} nowMs={Date.now()} />);
    await screen.findByText('مرکز تست');
    expect(screen.queryByText('-')).toBeNull();
  });
});
