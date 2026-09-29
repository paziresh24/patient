// Deterministic API responses for a typical legacy doctor (consult + office center).
// Shapes mirror real drprofile / ravi / seapi responses (captured 2026-09-28, PII replaced).
export const FIXTURE_SLUG = 'دکتر-تست-نمونه-0';

export const fixtureResponses = {
  slugValidation: {
    slug: FIXTURE_SLUG,
    id: 'owner-1',
    owner_id: 'owner-1',
    server_id: 1,
    user_id: 777,
  },
  rateDetails: { hide_rates: false, countOfFeedbacks: 12, details: { count_of_feedbacks: 12 } },
  reviews: { result: [{ id: 'r1', description: 'خوب' }], total: 1 },
  waitingTime: [{ center_id: '5532', waiting_time_title: 'کمتر از نیم ساعت' }],
  risman: null,
  fullName: { name: 'تست', family: 'نمونه' },
  expertise: [
    {
      alias_title: 'متخصص داخلی',
      degree: { name: 'متخصص' },
      expertise: { name: 'بیماریهای داخلی' },
      groups: [{ id: 5, name: 'داخلی', en_slug: 'internal' }],
      graduation_date: '1390-01-01',
    },
  ],
  image: { image: 'https://pic.paziresh24.com/api/image/1' },
  biography: { biography: 'بیوگرافی' },
  medicalCode: { medical_code: '123456' },
  centers: [
    { id: '5532', user_center_id: 'uc-consult', name: 'ویزیت آنلاین', city: 'تهران', city_en_slug: 'tehran', services: [] },
    { id: 'c-1', user_center_id: 'uc-1', name: 'مطب', city: 'تهران', city_en_slug: 'tehran', services: [] },
  ],
  gallery: [{ id: 'g1', image: 'https://pic.paziresh24.com/api/image/2' }],
  pageView: { page_view: 15238 },
  onlineServices: [
    {
      id: 's1',
      can_booking: true,
      can_request: false,
      duration: 15,
      request_description: '',
      terms_and_conditions: '',
      service: {
        id: 'svc-1',
        title: 'ویزیت آنلاین',
        price: 4000000,
        description: '',
        service_type_id: 1,
        server_id: 1,
      },
    },
  ],
  onlineChannels: ['chat'],
  internalLinks: [{ title: 'متخصص داخلی تهران', link: '/s/tehran/internal/' }],
  widgets: [],
  bikoInsurance: null,
  centerFacilities: {},
};
