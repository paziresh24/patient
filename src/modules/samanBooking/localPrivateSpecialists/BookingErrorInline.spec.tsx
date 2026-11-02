import { fireEvent, render, screen } from '@testing-library/react';
import BookingErrorInline, { FULL_FALLBACK_MESSAGE, UNAVAILABLE_NOW_MESSAGE } from './BookingErrorInline';
import { LOCAL_PRIVATE_SPECIALISTS } from './config';

const mockSendEvent = jest.fn();
jest.mock('@/common/services/splunk', () => ({
  splunkInstance: () => ({ sendEvent: (payload: any) => mockSendEvent(payload) }),
}));

const mockListProps = jest.fn();
jest.mock('./LocalPrivateSpecialists', () => ({
  LocalPrivateSpecialistsList: (props: any) => {
    mockListProps(props);
    return <div data-testid="inline-list" />;
  },
}));

const OWN = 'دکتر-عبدالمجید-طاهری-0';
const config = LOCAL_PRIVATE_SPECIALISTS[OWN];
const sent = (type: string) => mockSendEvent.mock.calls.map(([payload]) => payload).filter(payload => payload.type.endsWith(`-${type}`));

beforeEach(() => {
  mockSendEvent.mockClear();
  mockListProps.mockClear();
});

describe('BookingErrorInline', () => {
  it('code 29: one plain line instead of the system message, the demand line and the doctors bookable now', () => {
    render(<BookingErrorInline config={config} ownSlug={OWN} message="ارتباط با سیستم نوبت‌دهی این مرکز برقرار نیست." status={29} />);
    expect(screen.getByText(UNAVAILABLE_NOW_MESSAGE)).toBeInTheDocument();
    expect(screen.queryByText('ارتباط با سیستم نوبت‌دهی این مرکز برقرار نیست.')).not.toBeInTheDocument();
    expect(screen.getByTestId('local-specialists-demand')).toHaveTextContent(config.demandLine!);
    expect(screen.getByTestId('inline-list')).toBeInTheDocument();
  });

  it('full: the server message, else the fixed one', () => {
    const { unmount } = render(<BookingErrorInline config={config} ownSlug={OWN} message="نوبت‌های اینترنتی پزشک پر شده است." status={5500} />);
    expect(screen.getByText('نوبت‌های اینترنتی پزشک پر شده است.')).toBeInTheDocument();
    unmount();
    render(<BookingErrorInline config={config} ownSlug={OWN} message="" status={5500} />);
    expect(screen.getByText(FULL_FALLBACK_MESSAGE)).toBeInTheDocument();
  });

  it('request failed (no status, e.g. 429): the same plain line', () => {
    render(<BookingErrorInline config={config} ownSlug={OWN} message="متأسفانه در دقایق گذشته، درخواست های زیادی ارسال کرده‌اید" />);
    expect(screen.getByText(UNAVAILABLE_NOW_MESSAGE)).toBeInTheDocument();
  });

  it('the support contact comes last, after the suggestion', () => {
    render(<BookingErrorInline config={config} ownSlug={OWN} status={29} support={<a data-testid="support">@MMDP24</a>} />);
    expect(screen.getByTestId('inline-list').compareDocumentPosition(screen.getByTestId('support'))).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });
});

describe('BookingErrorInline — Splunk', () => {
  it('sends error-shown once, with what the server said and what the patient read', () => {
    const { rerender } = render(
      <BookingErrorInline config={config} ownSlug={OWN} message="ارتباط با سیستم نوبت‌دهی این مرکز برقرار نیست." status={29} centerId="408" />,
    );
    rerender(<BookingErrorInline config={config} ownSlug={OWN} message="ارتباط با سیستم نوبت‌دهی این مرکز برقرار نیست." status={29} centerId="408" />);
    expect(sent('error-shown')).toHaveLength(1);
    expect(sent('error-shown')[0].event).toEqual(
      expect.objectContaining({
        slug: OWN,
        placement: 'booking-error',
        error_status: 29,
        center_id: '408',
        demand_line: true,
        server_message: 'ارتباط با سیستم نوبت‌دهی این مرکز برقرار نیست.',
        shown_message: UNAVAILABLE_NOW_MESSAGE,
      }),
    );
  });

  it('a failed request is error_status none', () => {
    render(<BookingErrorInline config={config} ownSlug={OWN} message="خطا" />);
    expect(sent('error-shown')[0].event.error_status).toBe('none');
  });

  it('the list gets placement booking-error and the same fields on its events', () => {
    render(<BookingErrorInline config={config} ownSlug={OWN} status={5500} centerId="408" />);
    expect(mockListProps).toHaveBeenCalledWith(
      expect.objectContaining({
        placement: 'booking-error',
        eventFields: { error_status: 5500, center_id: '408', demand_line: true },
      }),
    );
  });

  it('a tap on the support contact sends click-support with its link, kept alive', () => {
    render(
      <BookingErrorInline config={config} ownSlug={OWN} status={29} support={<a href="https://ble.ir/MMDP24">@MMDP24</a>} />,
    );
    fireEvent.click(screen.getByText('@MMDP24'));
    expect(sent('click-support')).toHaveLength(1);
    expect(sent('click-support')[0]).toEqual(expect.objectContaining({ keepalive: true }));
    expect(sent('click-support')[0].event).toEqual(expect.objectContaining({ target: 'https://ble.ir/MMDP24', error_status: 29 }));
  });
});
