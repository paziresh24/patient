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

  it('the address «…» opens the tooltip and does not book; the address text is part of the box', async () => {
    mockCenters.mockClear();
    const long = 'تهران، بلوار فرحزادی، جنب مسجد جامع شهرک غرب، کلینیک امام علی، طبقه‌ی دوم، واحد ۴';
    const { container } = render(<DoctorCardV2 {...props} address={long} />);
    const more = container.querySelector('.vpp-box [data-address-more]') as HTMLElement;
    await act(async () => {
      fireEvent.click(more);
    });
    expect(mockCenters).not.toHaveBeenCalled();
    expect(container.textContent).toContain(long);
  });
});
