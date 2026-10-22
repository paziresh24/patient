import { extractSanjeIndicators, pickSanjeSignals } from './sanjeSignals';

describe('sanjeSignals', () => {
  it('فقط شاخص‌های «improve» را به پیشنهاد تبدیل می‌کند', () => {
    const signals = pickSanjeSignals([
      { key: 'inperson_absence', status: 'improve', score_impact: -0.3, ranking_impact: -21.39 },
      { key: 'online_absence', status: 'ok', score_impact: 0 },
      { key: 'booking_calendar', status: 'improve', score_impact: -5 },
      { key: 'in_person_waiting', status: 'improve', value: 42.4 },
      { key: 'online_waiting', status: 'ok', value: 30 },
      { key: 'delay_penalty', status: 'improve', title: 'برای 2 نوبت ویزیت آنلاین شما درخواست پیگیری تاخیر در پاسخگویی ثبت شده است.' },
      { key: 'main_photo', status: 'improve' },
    ]);
    expect(signals).toEqual([
      { kind: 'inperson_absence', reports: 3, affectsRanking: true },
      { kind: 'booking_calendar' },
      { kind: 'in_person_waiting', minutes: 42 },
      { kind: 'delay_followups', title: 'برای 2 نوبت ویزیت آنلاین شما درخواست پیگیری تاخیر در پاسخگویی ثبت شده است.' },
    ]);
  });

  it('بدون عدد جریمه تعداد گزارش را حدس نمی‌زند', () => {
    expect(pickSanjeSignals([{ key: 'inperson_absence', status: 'improve', score_impact: null }])).toEqual([
      { kind: 'inperson_absence', reports: null, affectsRanking: false },
    ]);
  });

  it('پاسخ خراب یا بدون indicators خالی است', () => {
    expect(extractSanjeIndicators(null)).toEqual([]);
    expect(extractSanjeIndicators({ indicators: 'x' })).toEqual([]);
    expect(extractSanjeIndicators({ indicators: [{ key: 'a' }, null] })).toEqual([{ key: 'a' }]);
  });
});
