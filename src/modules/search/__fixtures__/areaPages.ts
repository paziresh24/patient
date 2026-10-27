// DR-43 fixtures: the shape search-service answers for an area page and for its parent listing.
export const areaPageResponse = {
  search: { result: [], is_landing: false, pagination: { limit: 20, page: 1 }, total: 4, query_id: 'q' },
  selected_filters: { city: 'tehran', category: 'dermatology', area: 'saadat-abad' },
  filters: [
    {
      title: 'محله',
      name: 'area',
      type: 'radio',
      reset_href: '/s/tehran/dermatology/',
      items: [
        { title: 'ونک', value: 'vanak', href: '/s/tehran/dermatology/vanak/' },
        { title: 'سعادت‌آباد', value: 'saadat-abad', href: '/s/tehran/dermatology/saadat-abad/' },
      ],
    },
  ],
  area: { id: 'tehran-saadat-abad', slug: 'saadat-abad', name_fa: 'سعادت‌آباد', name_en: 'Saadat Abad', district_no: 2, city_slug: 'tehran', total: 4, indexable: true },
  seo_info: {
    title: 'بهترین دکتر پوست و مو در سعادت‌آباد تهران، نوبت اینترنتی',
    heading: 'دکتر پوست و مو در سعادت‌آباد',
    description: '۴ پزشک پوست و مو در سعادت‌آباد',
    canonical_link: 'https://www.paziresh24.com/s/tehran/dermatology/',
    breadcrumbs: [],
    jsonld: [
      { href: 'https://www.paziresh24.com/', name: 'پذیرش۲۴' },
      { href: 'https://www.paziresh24.com/s/tehran/', name: 'تهران' },
      { href: 'https://www.paziresh24.com/s/tehran/dermatology/', name: 'پوست و مو' },
      { href: 'https://www.paziresh24.com/s/tehran/dermatology/saadat-abad/', name: 'سعادت‌آباد' },
    ],
  },
};

export const parentPageResponse = {
  search: { result: [], is_landing: false, pagination: { limit: 20, page: 1 }, total: 1074, query_id: 'q' },
  selected_filters: { city: 'tehran', category: 'dermatology' },
  seo_info: {
    title: 'پزشک گروه پوست و مو در تهران',
    heading: 'بهترین پزشکان متخصص پوست و مو تهران',
    description: '',
    canonical_link: null,
    breadcrumbs: [],
    jsonld: [
      { href: 'https://www.paziresh24.com/', name: 'پذیرش۲۴' },
      { href: 'https://www.paziresh24.com/s/tehran/', name: 'تهران' },
      { href: 'https://www.paziresh24.com/s/tehran/dermatology/', name: 'پوست و مو' },
    ],
  },
  filters: [
    {
      title: 'محله',
      name: 'area',
      type: 'radio',
      items: [
        { title: 'ونک', value: 'vanak', count: 12, href: '/s/tehran/dermatology/vanak/' },
        { title: 'سعادت‌آباد', value: 'saadat-abad', count: 4, href: '/s/tehran/dermatology/saadat-abad/' },
      ],
    },
  ],
};
