import { pickBookingForBook, buildHandoffUrl, extractBalance } from '../utils';

describe('chat-recovery utils', () => {
  const bookings = [
    { bookId: '111', centerId: '5532', referenceCode: 'R1', nationalCode: '001' },
    { bookId: '222', centerId: '700', referenceCode: 'R2', nationalCode: '001' },
  ] as any[];

  describe('pickBookingForBook — the cancel guard', () => {
    it('resolves only an id present in the user’s own fetched list', () => {
      expect(pickBookingForBook(bookings, '111')?.referenceCode).toBe('R1');
    });

    it('never resolves an id the list does not contain (fails closed)', () => {
      expect(pickBookingForBook(bookings, '999')).toBeNull();
      expect(pickBookingForBook(bookings, '')).toBeNull();
      expect(pickBookingForBook([], '111')).toBeNull();
    });
  });

  describe('buildHandoffUrl — the booking-page deep link', () => {
    it('maps /dr/ profile to the online-visit booking page with skipTimeSelectStep', () => {
      expect(buildHandoffUrl({ profile_url: '/dr/دکتر-سارا-محمدی/' })).toBe(
        '/booking/دکتر-سارا-محمدی/?centerId=5532&skipTimeSelectStep=true'
      );
    });

    it('keeps existing query params and appends with &', () => {
      expect(buildHandoffUrl({ profile_url: '/dr/x/?utm=test' })).toBe(
        '/booking/x/?utm=test&centerId=5532&skipTimeSelectStep=true'
      );
    });

    it('returns null for a non-profile url (fails closed)', () => {
      expect(buildHandoffUrl({ profile_url: 'https://example.com/x' })).toBeNull();
      expect(buildHandoffUrl({ profile_url: '' })).toBeNull();
    });
  });

  describe('extractBalance — defensive katibe envelope reading', () => {
    it('reads known shapes', () => {
      expect(extractBalance({ data: { balance: 300000 } })).toBe(300000);
      expect(extractBalance({ data: { result: { balance: '250000' } } })).toBe(250000);
      expect(extractBalance({ balance: 0 })).toBe(0);
    });

    it('returns null when nothing numeric exists (caller keeps polling)', () => {
      expect(extractBalance({ data: {} })).toBeNull();
      expect(extractBalance(undefined)).toBeNull();
      expect(extractBalance({ data: { balance: 'abc' } })).toBeNull();
    });
  });
});
