import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { DoctorCardV2 } from './doctorCardV2';

const mockCenters = jest.fn();
const mockServices = jest.fn();
jest.mock('@/common/apis/services/doctor/getDoctorCenters', () => ({ getDoctorCenters: (...a: unknown[]) => mockCenters(...a) }));
jest.mock('@/common/apis/services/doctor/getDoctorCenterServices', () => ({
  getDoctorCenterServices: (...a: unknown[]) => mockServices(...a),
}));
// The phone sheet (DsDrawer) is a portal that does not stop clicks: React still bubbles them up the component tree.
// A plain portal stands in for it, so the test is about the card, not the drawer's animation.
jest.mock('@/common/components/atom/modal/modal', () => {
  const { createPortal } = require('react-dom');
  const M = ({ isOpen, children }: { isOpen: boolean; children: unknown }) => (isOpen ? createPortal(children, document.body) : null);
  return { __esModule: true, default: M, Modal: M };
});
jest.mock('next/dynamic', () => ({
  __esModule: true,
  default: (_loader: unknown, opts?: { loading?: () => unknown }) => opts?.loading ?? (() => null),
}));

const props = {
  variant: 'icon' as const,
  kind: 'clinic' as const,
  slug: 'دکتر-چندمرکزی',
  title: 'آرزو نجاری',
  subTitle: 'متخصص قلب',
  url: { destination: '/dr/x/', title: 'دکتر آرزو نجاری' },
  rateCount: 10,
  satisfactionPercent: 90,
  address: 'تهران، بلوار فرحزادی',
  actionButtons: [{ title: 'نوبت‌دهی', outline: true, top_title: 'اولین نوبت: فردا', url: '/dr/x/' }],
  presence: { resolved: true, presence: null },
  live: true,
};

describe('live card: «انتخاب مرکز درمانی» sheet (Mr. Ghane BookingTapMark) inside the card', () => {
  it('a centre tap goes to booking only: it never reaches the box link (the bug: profile navigation cut it off and the sheet stayed busy)', async () => {
    mockCenters.mockResolvedValue([
      { id: 'c1', name: 'مطب یک', address: 'خیابان الف' },
      { id: 'c2', name: 'بیمارستان دو' },
    ]);
    mockServices.mockResolvedValue([]);
    const push = jest.spyOn(require('next/router').default, 'push').mockImplementation(() => Promise.resolve(true));
    const eventTrigger = jest.fn();
    const { container } = render(<DoctorCardV2 {...props} eventTrigger={eventTrigger} />);
    const box = container.querySelector('.vpp-box') as HTMLElement;
    expect(box).not.toBeNull();
    await act(async () => {
      fireEvent.click(within(box).getByText('ویزیت حضوری'));
    });
    const sheet = await screen.findByTestId('vpp-centers');
    // the card's click event (search_click_position, the CTR of each arm) is sent for the box tap, once
    expect(eventTrigger).toHaveBeenCalledTimes(1);
    expect(eventTrigger).toHaveBeenCalledWith('action-button', 'نوبت‌دهی');
    eventTrigger.mockClear();
    await act(async () => {
      fireEvent.click(within(sheet).getByText('بیمارستان دو'));
    });
    expect(push).toHaveBeenCalledTimes(1);
    expect(push).toHaveBeenCalledWith(`/booking/${encodeURIComponent('دکتر-چندمرکزی')}?centerId=c2`);
    // the box link's own handler (and its navigation to the profile) never ran for the centre tap
    expect(eventTrigger).not.toHaveBeenCalled();
    push.mockRestore();
  });

  it('one centre: straight to booking at that centre', async () => {
    mockCenters.mockResolvedValue([{ id: 'c1', name: 'مطب یک' }]);
    mockServices.mockResolvedValue([]);
    const push = jest.spyOn(require('next/router').default, 'push').mockImplementation(() => Promise.resolve(true));
    const { container } = render(<DoctorCardV2 {...props} />);
    await act(async () => {
      fireEvent.click(within(container.querySelector('.vpp-box') as HTMLElement).getByText('ویزیت حضوری'));
    });
    expect(push).toHaveBeenCalledWith(`/booking/${encodeURIComponent('دکتر-چندمرکزی')}?centerId=c1`);
    expect(screen.queryByTestId('vpp-centers')).toBeNull();
    push.mockRestore();
  });

  it('the centres cannot be read (network, 5xx): the tap still goes to the booking page, never a dead tap', async () => {
    mockCenters.mockRejectedValue(new Error('502'));
    const push = jest.spyOn(require('next/router').default, 'push').mockImplementation(() => Promise.resolve(true));
    const { container } = render(<DoctorCardV2 {...props} />);
    await act(async () => {
      fireEvent.click(within(container.querySelector('.vpp-box') as HTMLElement).getByText('ویزیت حضوری'));
    });
    expect(push).toHaveBeenCalledWith(`/booking/${encodeURIComponent('دکتر-چندمرکزی')}`);
    push.mockRestore();
  });

  it('a second tap while the centres load does nothing (one request, one sheet)', async () => {
    let release: (v: unknown) => void = () => undefined;
    mockCenters.mockReset();
    mockCenters.mockReturnValue(new Promise(r => (release = r)));
    const { container } = render(<DoctorCardV2 {...props} />);
    const btn = within(container.querySelector('.vpp-box') as HTMLElement).getByText('ویزیت حضوری');
    await act(async () => {
      fireEvent.click(btn);
      fireEvent.click(btn);
    });
    await act(async () => release([{ id: 'c1', name: 'مطب یک' }, { id: 'c2', name: 'مطب دو' }]));
    expect(mockCenters).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('vpp-centers')).toBeTruthy();
  });

  it('after leaving for booking, the box works again once the page has changed (Back to the kept-alive search)', async () => {
    mockCenters.mockReset();
    mockCenters.mockResolvedValue([]);
    const Router = require('next/router').default;
    const push = jest.spyOn(Router, 'push').mockImplementation(() => Promise.resolve(true));
    const { container } = render(<DoctorCardV2 {...props} />);
    const box = container.querySelector('.vpp-box') as HTMLElement;
    await act(async () => {
      fireEvent.click(within(box).getByText('ویزیت حضوری'));
    });
    expect(push).toHaveBeenCalledTimes(1);
    expect(box.hasAttribute('data-tap-busy')).toBe(true);
    await act(async () => {
      fireEvent.click(within(box).getByText('ویزیت حضوری'));
    });
    expect(push).toHaveBeenCalledTimes(1); // still leaving: ignored
    act(() => Router.events.emit('routeChangeComplete', '/booking/x'));
    expect(box.hasAttribute('data-tap-busy')).toBe(false);
    await act(async () => {
      fireEvent.click(within(box).getByText('ویزیت حضوری'));
    });
    expect(push).toHaveBeenCalledTimes(2);
    push.mockRestore();
  });

  it('choosing a centre closes the sheet once the booking page is reached; Back finds it closed and usable', async () => {
    mockCenters.mockReset();
    mockCenters.mockResolvedValue([{ id: 'c1', name: 'مطب یک' }, { id: 'c2', name: 'مطب دو' }]);
    mockServices.mockResolvedValue([]);
    const Router = require('next/router').default;
    const push = jest.spyOn(Router, 'push').mockImplementation(() => {
      Router.events.emit('routeChangeStart', '/booking/x');
      Router.events.emit('routeChangeComplete', '/booking/x');
      return Promise.resolve(true);
    });
    const { container } = render(<DoctorCardV2 {...props} />);
    await act(async () => {
      fireEvent.click(within(container.querySelector('.vpp-box') as HTMLElement).getByText('ویزیت حضوری'));
    });
    expect(screen.getByTestId('vpp-centers')).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByText('مطب دو'));
    });
    expect(push).toHaveBeenCalledWith(`/booking/${encodeURIComponent('دکتر-چندمرکزی')}?centerId=c2`);
    expect(screen.queryByTestId('vpp-centers')).toBeNull(); // not left over the booking page, nor on Back
    // Back to the kept-alive search page: the tap opens it again, buttons enabled
    await act(async () => {
      fireEvent.click(within(container.querySelector('.vpp-box') as HTMLElement).getByText('ویزیت حضوری'));
    });
    const again = screen.getByText('مطب یک').closest('button') as HTMLButtonElement;
    expect(again.disabled).toBe(false);
    push.mockRestore();
  });

  it('a cancelled navigation (push resolves false, routeChangeError) leaves the sheet usable', async () => {
    mockCenters.mockReset();
    mockCenters.mockResolvedValue([{ id: 'c1', name: 'مطب یک' }, { id: 'c2', name: 'مطب دو' }]);
    mockServices.mockResolvedValue([]);
    const Router = require('next/router').default;
    const push = jest.spyOn(Router, 'push').mockImplementation(() => {
      Router.events.emit('routeChangeStart', '/booking/x');
      Router.events.emit('routeChangeError', new Error('cancelled'), '/booking/x');
      return Promise.resolve(false);
    });
    const { container } = render(<DoctorCardV2 {...props} />);
    await act(async () => {
      fireEvent.click(within(container.querySelector('.vpp-box') as HTMLElement).getByText('ویزیت حضوری'));
    });
    await act(async () => {
      fireEvent.click(screen.getByText('مطب دو'));
    });
    expect((screen.getByText('مطب یک').closest('button') as HTMLButtonElement).disabled).toBe(false);
    push.mockRestore();
  });

  it('a navigation that fails leaves the sheet usable (no forbidden cursor)', async () => {
    mockCenters.mockReset();
    mockCenters.mockResolvedValue([{ id: 'c1', name: 'مطب یک' }, { id: 'c2', name: 'مطب دو' }]);
    mockServices.mockResolvedValue([]);
    const Router = require('next/router').default;
    const push = jest.spyOn(Router, 'push').mockImplementation(() => Promise.reject(new Error('cancelled')));
    const { container } = render(<DoctorCardV2 {...props} />);
    await act(async () => {
      fireEvent.click(within(container.querySelector('.vpp-box') as HTMLElement).getByText('ویزیت حضوری'));
    });
    await act(async () => {
      fireEvent.click(screen.getByText('مطب دو'));
    });
    expect((screen.getByText('مطب یک').closest('button') as HTMLButtonElement).disabled).toBe(false);
    push.mockRestore();
  });

  it('the address «…» opens the tooltip and does not book; the address text is part of the box', async () => {
    mockCenters.mockClear();
    const long = 'تهران، بلوار فرحزادی، جنب مسجد جامع شهرک غرب، کلینیک امام علی، طبقه‌ی دوم، واحد ۴';
    const eventTrigger = jest.fn();
    const { container } = render(<DoctorCardV2 {...props} address={long} eventTrigger={eventTrigger} />);
    const more = container.querySelector('.vpp-box [data-address-more]') as HTMLElement;
    await act(async () => {
      fireEvent.click(more);
    });
    expect(mockCenters).not.toHaveBeenCalled();
    expect(eventTrigger).not.toHaveBeenCalled(); // a tooltip is not a click on the card
    expect(container.textContent).toContain(long);
  });
});

describe('live card: leaving for booking leaves a clean Back (owner 2026-11-11)', () => {
  afterEach(() => {
    require('@/modules/booking/utils/fromSearchCard').clearFromSearchCard();
    window.history.replaceState(null, '', '/');
  });

  it('a centre chosen in the phone sheet replaces the sheet entry (Back goes straight to the results, no jump)', async () => {
    mockCenters.mockResolvedValue([
      { id: 'c1', name: 'مطب یک' },
      { id: 'c2', name: 'بیمارستان دو' },
    ]);
    mockServices.mockResolvedValue([]);
    const Router = require('next/router').default;
    const push = jest.spyOn(Router, 'push').mockImplementation(() => Promise.resolve(true));
    const replace = jest.spyOn(Router, 'replace').mockImplementation(() => Promise.resolve(true));
    const { container } = render(<DoctorCardV2 {...props} />);
    await act(async () => {
      fireEvent.click(within(container.querySelector('.vpp-box') as HTMLElement).getByText('ویزیت حضوری'));
    });
    const sheet = await screen.findByTestId('vpp-centers');
    // the real phone sheet (useSheetHistory) sits on its own history entry
    window.history.pushState({ __p24sheets: 1 }, '', '/s/tehran/?sheets=vpp-centers');
    await act(async () => {
      fireEvent.click(within(sheet).getByText('بیمارستان دو'));
    });
    expect(replace).toHaveBeenCalledWith(`/booking/${encodeURIComponent('دکتر-چندمرکزی')}?centerId=c2`);
    expect(push).not.toHaveBeenCalled();
    push.mockRestore();
    replace.mockRestore();
  });

  it('every way to the booking page marks it as reached from the search card (for that doctor)', async () => {
    const { cameFromSearchCard } = require('@/modules/booking/utils/fromSearchCard');
    const Router = require('next/router').default;
    const push = jest.spyOn(Router, 'push').mockImplementation(() => Promise.resolve(true));
    for (const centers of [[{ id: 'c1', name: 'مطب یک' }], [], null]) {
      require('@/modules/booking/utils/fromSearchCard').clearFromSearchCard();
      if (centers === null) mockCenters.mockRejectedValue(new Error('500'));
      else mockCenters.mockResolvedValue(centers);
      mockServices.mockResolvedValue([]);
      const { container, unmount } = render(<DoctorCardV2 {...props} />);
      expect(cameFromSearchCard('دکتر-چندمرکزی')).toBe(false);
      await act(async () => {
        fireEvent.click(within(container.querySelector('.vpp-box') as HTMLElement).getByText('ویزیت حضوری'));
      });
      expect(cameFromSearchCard('دکتر-چندمرکزی')).toBe(true);
      expect(cameFromSearchCard('دکتر-دیگر')).toBe(false);
      unmount();
    }
    push.mockRestore();
  });
});
