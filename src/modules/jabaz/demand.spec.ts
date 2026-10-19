import { parseDemand } from './demand';
import taheri from './__fixtures__/demand-taheri.json';

describe('jabaz demand line (appointment-odds service)', () => {
  it('shows the service’s own line for a high-competition doctor (real answer, Taheri)', () => {
    expect(parseDemand(taheri)).toEqual({ text: 'کمتر از نیمی از مراجعان، موفق به دریافت نوبت شدند' });
    expect(parseDemand({ status: 'ready', queueLine: ' بیشتر مراجعان، موفق به دریافت نوبت شدند ' })).toEqual({
      text: 'بیشتر مراجعان، موفق به دریافت نوبت شدند',
    });
  });

  it('shows nothing when the service answers with no line (easy to book, or no history)', () => {
    expect(parseDemand({ ...taheri, queueLine: null })).toBeNull();
    expect(parseDemand({ status: 'stale', displayDecision: { state: 'hide_widget' }, queueLine: null })).toBeNull();
    expect(parseDemand({ status: 'ready' })).toBeNull();
  });

  it('keeps the fixed line until the service answers', () => {
    expect(parseDemand(null)).toBeUndefined();
    expect(parseDemand({ status: 'warming_up' })).toBeUndefined();
    expect(parseDemand({ status: 'not_found' })).toBeUndefined();
  });
});
