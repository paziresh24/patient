import {
  isPsychologistExpertiseName,
  isPsychologistGroupSlug,
  isPsychologistProfile,
  sessionWordingFor,
  toSessionWording,
} from './psychologistWording';

describe('psychologistWording', () => {
  it('detects a psychologist in the profile shape and in the booking shape', () => {
    expect(isPsychologistProfile({ group_expertises: [{ en_slug: 'psychology' }] })).toBe(true);
    expect(isPsychologistProfile([{ expertise_groups: [{ en_slug: 'psychology' }] }])).toBe(true);
    expect(isPsychologistProfile({ expertises: [{ groups: [{ en_slug: 'psychology' }] }] })).toBe(true);
  });

  it('does not treat doctors or psychiatrists as psychologists', () => {
    expect(isPsychologistProfile({ group_expertises: [{ en_slug: 'dermatology' }] })).toBe(false);
    expect(isPsychologistProfile({ group_expertises: [{ en_slug: 'psychiatry' }] })).toBe(false);
    expect(isPsychologistProfile(undefined)).toBe(false);
    expect(isPsychologistExpertiseName('روان‌پزشک')).toBe(false);
    expect(isPsychologistExpertiseName('کارشناس ارشد روانشناسی بالینی')).toBe(true);
  });

  it('detects a psychologist from the group slug string only', () => {
    expect(isPsychologistGroupSlug('psychology')).toBe(true);
    expect(isPsychologistGroupSlug('psychiatry')).toBe(false);
    expect(isPsychologistGroupSlug(undefined)).toBe(false);
  });

  it('rewrites only the approved phrases', () => {
    expect(toSessionWording('ویزیت آنلاین')).toBe('جلسه آنلاین');
    expect(toSessionWording('آنلاین ویزیت شوید')).toBe('جلسه آنلاین');
    expect(toSessionWording('شروع ویزیت با آرزو آرپنائی')).toBe('شروع جلسه با آرزو آرپنائی');
    expect(toSessionWording('شروع ویزیت آنلاین امروز ۱۰ صبح')).toBe('شروع جلسه آنلاین امروز ۱۰ صبح');
    expect(toSessionWording('شروع ویزیت')).toBe('شروع جلسه');
    expect(toSessionWording('پرداخت و شروع ویزیت')).toBe('پرداخت و شروع جلسه');
    expect(toSessionWording('امکان برقراری تماس با این پزشک وجود دارد.')).toBe('امکان برقراری تماس با این درمانگر وجود دارد.');
    expect(toSessionWording('مدت زمان گفت‌وگو: 30 دقیقه')).toBe('مدت زمان گفت‌وگو: 30 دقیقه');
  });

  it('leaves doctors untouched', () => {
    expect(sessionWordingFor(false, 'شروع ویزیت با دکتر')).toBe('شروع ویزیت با دکتر');
    expect(sessionWordingFor(true, 'شروع ویزیت با دکتر')).toBe('شروع جلسه با دکتر');
  });
});
