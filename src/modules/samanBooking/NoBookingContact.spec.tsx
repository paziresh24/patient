/**
 * NoBookingContact surfaces the doctor's OWN clinic phone/address inside the no-booking state,
 * above the substitute suggestion (owner 2026-10-12): the visitor came for this doctor, not for
 * any same-specialty doctor.
 */
import { render, screen, fireEvent } from '@testing-library/react';
import NoBookingContact from './NoBookingContact';

const sendEvent = jest.fn();

jest.mock('@/common/services/splunk', () => ({ splunkInstance: () => ({ sendEvent }) }));
jest.mock('@/common/hooks/useCustomize', () => ({ __esModule: true, default: () => ({}) }));
jest.mock('@/common/utils/openGoogleMap', () => ({ openGoogleMap: jest.fn() }));

const officeCenter = {
  id: '12',
  center_type: 1,
  city: 'تهران',
  address: 'خیابان ولیعصر، برج آ',
  display_number_array: ['02112345678', '02187654321'],
  map: { lat: 35.7, lon: 51.4 },
};

describe('NoBookingContact', () => {
  beforeEach(() => sendEvent.mockClear());

  it("shows the doctor's own office phone and address, hiding the consult center", () => {
    render(
      <NoBookingContact
        displayName="دکتر بهرادمنش"
        centers={[{ id: '5532', display_number_array: ['02100000000'] }, officeCenter]}
      />,
    );
    expect(screen.getByText('مطب دکتر بهرادمنش')).toBeDefined();
    expect(screen.getByText('تهران - خیابان ولیعصر، برج آ')).toBeDefined();
    expect(screen.getByText('02112345678')).toBeDefined();
    expect(screen.getByText('02187654321')).toBeDefined();
    expect(screen.getByText('مشاهده در نقشه و مسیریابی')).toBeDefined();
    // The consult (online-visit) center is not a place the patient can walk into.
    expect(screen.queryByText('02100000000')).toBeNull();
  });

  it('renders nothing when the doctor has no physical center', () => {
    const { container } = render(
      <NoBookingContact displayName="د" centers={[{ id: '5532', display_number_array: ['02100000000'] }]} />,
    );
    expect(container.innerHTML).toBe('');
  });

  it('logs a contact event when a phone number is tapped', () => {
    render(<NoBookingContact displayName="د" centers={[officeCenter]} />);
    fireEvent.click(screen.getByText('02112345678'));
    expect(sendEvent.mock.calls[0][0]).toMatchObject({ group: 'doctor profile', type: 'no-booking contact' });
    expect(sendEvent.mock.calls[0][0].event).toMatchObject({ kind: 'phone', center_id: '12' });
  });
});
