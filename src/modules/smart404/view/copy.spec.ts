import { parsePath } from '../engine/parse';
import type { Resolution } from '../engine/resolve';
import { copyOf, primaryAction } from './copy';

const res = (path: string, over: Partial<Resolution>): Resolution => ({
  scenario: 'general',
  parsed: parsePath(path),
  markLine: '',
  title: '',
  subtitle: '',
  sections: [],
  actions: [],
  serverAdvice: { status: 404 },
  ...over,
});

describe('smart404 page copy and destinations', () => {
  it('an office the site named but the search did not bring: the doctor page is still the way on', () => {
    const r = res('/dr/-بیمارستان--102/', {
      scenario: 'doctor_office',
      name: 'دکتر محمدرضا رسولی',
      actions: [{ text: 'رفتن به صفحه دکتر محمدرضا رسولی', href: '/dr/دکتر--محمدرضا-رسولی/' }],
    });
    expect(primaryAction(r)?.href).toBe('/dr/دکتر--محمدرضا-رسولی/');
  });

  it.each(['a', 'b'] as const)('design %s never prints an empty or latin name', variant => {
    for (const scenario of ['doctor_office', 'doctor_moved', 'doctor_gone_unknown', 'center_moved'] as const) {
      const copy = copyOf(res('/dr/dr-x/', { scenario, name: 'ali rezaei' }), variant);
      expect(copy.title).not.toMatch(/ali|^\s|\s\s|undefined/);
    }
  });

  it('only an office says the address changed; a namesake is a question', () => {
    expect(copyOf(res('/dr/x/', { scenario: 'doctor_moved', name: 'دکتر علی رضایی' }), 'b').label).toBe('صفحه پیدا نشد');
    expect(copyOf(res('/dr/x/', { scenario: 'doctor_moved', name: 'دکتر علی رضایی' }), 'a').title).toContain('؟');
    expect(copyOf(res('/dr/x/', { scenario: 'doctor_office', name: 'دکتر علی رضایی' }), 'b').label).toBe('آدرس مطب عوض شده');
  });

  it('a dead appointment link leads to «نوبت‌های من»; an unknown page to nowhere else', () => {
    expect(primaryAction(res('/factor/x/', { scenario: 'appointment' }))?.href).toBe('/patient/appointments/');
    expect(primaryAction(res('/about-old/', { scenario: 'general' }))).toBeUndefined();
  });
});
