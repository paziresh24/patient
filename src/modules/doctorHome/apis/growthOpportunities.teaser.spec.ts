import { getGrowthPathTeaser, normalizeGrowthPath } from './growthPath';

describe('getGrowthPathTeaser', () => {
  it('teases the active step and remaining count', () => {
    const path = normalizeGrowthPath({
      completed_count: 8,
      total_count: 16,
      steps: [
        { state: 'done', title: 'قبلی' },
        { state: 'active', title: 'تکمیل ساعات کاری' },
        { state: 'upcoming', title: 'بعدی' },
      ],
    });
    expect(path).not.toBeNull();
    expect(getGrowthPathTeaser(path!)).toEqual({
      remaining: 8,
      percent: 50,
      stepTitle: 'تکمیل ساعات کاری',
      complete: false,
    });
  });
});

describe('normalizeGrowthPath indicators', () => {
  it('attaches indicators for a step key from the payload map', () => {
    const path = normalizeGrowthPath(
      {
        steps: [{ state: 'active', title: 'تکمیل پروفایل', key: 'profile', action_url: 'https://example.com' }],
      },
      {
        indicators: {
          profile: {
            بازدید: 1200,
            امتیاز: { label: 'رضایت', value: 4.6, unit: 'از ۵' },
          },
        },
      },
    );

    expect(path?.steps[0].indicators).toEqual([
      { key: 'بازدید', label: 'بازدید', value: 1200 },
      { key: 'امتیاز', label: 'رضایت', value: 4.6, unit: 'از ۵' },
    ]);
    expect(path?.steps[0].action_url).toBe('https://example.com');
  });

  it('prefers indicators written on the step itself', () => {
    const path = normalizeGrowthPath(
      {
        steps: [
          {
            state: 'active',
            title: 'ساعات کاری',
            key: 'workhours',
            action: { url: '/app/workhour/', label: 'تنظیم ساعات' },
            indicators: [{ label: 'ساعت فعال', value: 12 }],
          },
        ],
      },
      { indicators: { workhours: { ignored: 1 } } },
    );

    expect(path?.steps[0].indicators).toEqual([{ label: 'ساعت فعال', value: 12 }]);
    expect(path?.steps[0].action_label).toBe('تنظیم ساعات');
    expect(path?.steps[0].action_url).toBe('/app/workhour/');
  });

  it('matches root indicators[] by the same key as the step', () => {
    const path = normalizeGrowthPath(
      {
        steps: [{ state: 'active', title: 'ویزیت آنلاین', key: 'online_visit_active', group: 'availability' }],
      },
      {
        indicators: [
          {
            key: 'city_province',
            group: 'trust_profile',
            title: 'شهر',
            status: 'ok',
          },
          {
            key: 'online_visit_active',
            group: 'availability',
            title: 'ویزیت آنلاین خود را فعال کنید.',
            subtitle: 'برای رشد رتبه مهم است.',
            status: 'improve',
            action_url: 'https://example.com/online',
          },
        ],
      },
    );

    expect(path?.steps[0].indicators).toEqual([
      {
        key: 'online_visit_active',
        label: 'ویزیت آنلاین خود را فعال کنید.',
        value: null,
        hint: 'برای رشد رتبه مهم است.',
        status: 'improve',
        action_url: 'https://example.com/online',
      },
    ]);
    expect(path?.steps[0].action_url).toBe('https://example.com/online');
  });
});
