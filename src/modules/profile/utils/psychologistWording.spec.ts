import {
  isPsychologistExpertiseName,
  isPsychologistProfile,
  isPsychologistSearchExpertises,
  searchActionTitleFor,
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

  describe('search result card button', () => {
    const psychologist = { expertises: [{ expertise_groups: [{ name: 'روانشناسی' }] }] };
    const doctor = { expertises: [{ expertise_groups: [{ name: 'پوست و مو' }] }] };
    const psychiatrist = { expertises: [{ expertise_groups: [{ name: 'روانپزشکی' }] }] };

    it('detects a psychologist from the group name (the search API has no slug)', () => {
      expect(isPsychologistSearchExpertises(psychologist)).toBe(true);
      expect(isPsychologistSearchExpertises(psychologist.expertises)).toBe(true);
      expect(isPsychologistSearchExpertises({ expertises: [{ expertise_groups: [{ en_slug: 'psychology' }] }] })).toBe(true);
    });

    it('does not match doctors, psychiatrists or missing data', () => {
      expect(isPsychologistSearchExpertises(doctor)).toBe(false);
      expect(isPsychologistSearchExpertises(psychiatrist)).toBe(false);
      expect(isPsychologistSearchExpertises(undefined)).toBe(false);
      expect(isPsychologistSearchExpertises({})).toBe(false);
    });

    it('renames only the online-visit button, only for a psychologist', () => {
      expect(searchActionTitleFor('ویزیت آنلاین', psychologist)).toBe('جلسه آنلاین');
      expect(searchActionTitleFor('نوبت‌دهی', psychologist)).toBe('نوبت‌دهی');
      expect(searchActionTitleFor('ویزیت آنلاین', doctor)).toBe('ویزیت آنلاین');
      expect(searchActionTitleFor('ویزیت آنلاین', psychiatrist)).toBe('ویزیت آنلاین');
      expect(searchActionTitleFor('ویزیت آنلاین', undefined)).toBe('ویزیت آنلاین');
    });
  });
});
