import { constructUrlWithQuery } from '@/modules/hamdast/utils/appUrl';
import { buildVardastActionFrameQueries } from './buildVardastActionFrameQueries';

describe('buildVardastActionFrameQueries', () => {
  it('mirrors appointment_id from action parameters into bookingId and sets hostOrigin', () => {
    const queries = buildVardastActionFrameQueries({
      chatId: 'chat-42',
      action: {
        title: 'صدور نسخه',
        app_key: 'p24pr',
        parameters: { appointment_id: '987654' },
      },
      origin: 'https://paziresh24.com',
    });

    expect(queries).toEqual({
      'hami.chat_id': 'chat-42',
      'open_from': 'vardast',
      'appointment_id': '987654',
      'bookingId': '987654',
      'hostOrigin': 'https://paziresh24.com',
    });

    const embedUrl = constructUrlWithQuery(
      'https://prescription.paziresh24.com/prescribe?embed=1&host=chat&hostOrigin=https://www.paziresh24.com&centerId=5532',
      queries,
    );
    const parsed = new URL(embedUrl);

    expect(parsed.origin + parsed.pathname).toBe('https://prescription.paziresh24.com/prescribe');
    expect(parsed.searchParams.get('embed')).toBe('1');
    expect(parsed.searchParams.get('host')).toBe('chat');
    expect(parsed.searchParams.get('centerId')).toBe('5532');
    expect(parsed.searchParams.get('hostOrigin')).toBe('https://paziresh24.com');
    expect(parsed.searchParams.get('bookingId')).toBe('987654');
    expect(parsed.searchParams.get('appointment_id')).toBe('987654');
    expect(parsed.searchParams.get('hami.chat_id')).toBe('chat-42');
    expect(parsed.searchParams.get('open_from')).toBe('vardast');
  });

  it('falls back to appointmentId prop when action parameters omit appointment_id', () => {
    const queries = buildVardastActionFrameQueries({
      chatId: 'chat-7',
      appointmentId: '112233',
      action: {
        title: 'صدور نسخه',
        app_key: 'p24pr',
      },
    });

    expect(queries.appointment_id).toBe('112233');
    expect(queries.bookingId).toBe('112233');
    expect(queries.hostOrigin).toBeUndefined();
  });

  it('respects an explicit bookingId provided in action parameters', () => {
    const queries = buildVardastActionFrameQueries({
      chatId: 'chat-7',
      appointmentId: '112233',
      action: {
        title: 'صدور نسخه',
        app_key: 'p24pr',
        parameters: { bookingId: '555666' },
      },
    });

    expect(queries.appointment_id).toBe('112233');
    expect(queries.bookingId).toBe('555666');
  });
});
