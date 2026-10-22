import { render, screen } from '@testing-library/react';
import ReceiptActionButtons from './ReceiptActionButtons';

const bookDetailsData = {
  book_id: 'b-1',
  center_id: '5532',
  reference_code: '123',
  is_deleted: false,
  book_status: 'not_visited',
  patient: { national_code: '0000000000' },
  doctor: { display_name: 'دکتر تست' },
  selected_online_visit_channel: {},
};

beforeAll(() => {
  window.matchMedia =
    window.matchMedia ||
    ((query: string) =>
      ({
        matches: false,
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      } as any));
});

const cancelButtons = () => screen.queryAllByText('لغو نوبت');

describe('ReceiptActionButtons — hideCancel (refund-destination-choice rollout)', () => {
  it('keeps Plasmic «لغو نوبت» when hideCancel is not set (today’s behaviour)', () => {
    render(<ReceiptActionButtons bookDetailsData={bookDetailsData} specialities={[]} type="visitOnline" />);
    expect(cancelButtons().length).toBeGreaterThan(0);
  });

  it('removes Plasmic «لغو نوبت» when hideCancel is set', () => {
    render(<ReceiptActionButtons bookDetailsData={bookDetailsData} specialities={[]} type="visitOnline" hideCancel />);
    expect(cancelButtons()).toHaveLength(0);
  });
});
