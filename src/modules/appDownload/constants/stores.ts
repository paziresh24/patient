export interface AppStore {
  id: 'bazaar' | 'googleplay' | 'myket';
  label: string;
  href: string;
  icon: string;
}

const PACKAGE_ID = 'com.paziresh24.paziresh24';

export const APP_STORES: AppStore[] = [
  {
    id: 'bazaar',
    label: 'دریافت از کافه‌بازار',
    href: `https://cafebazaar.ir/app/${PACKAGE_ID}/`,
    icon: '/img/app-download/bazaar.png',
  },
  {
    id: 'googleplay',
    label: 'دریافت از گوگل‌پلی',
    href: `https://play.google.com/store/apps/details?id=${PACKAGE_ID}`,
    icon: '/img/app-download/googleplay.png',
  },
  {
    id: 'myket',
    label: 'دریافت از مایکت',
    href: `https://myket.ir/app/${PACKAGE_ID}/`,
    icon: '/img/app-download/myket.png',
  },
];

export const CELL_PATTERN = /^09\d{9}$/;
