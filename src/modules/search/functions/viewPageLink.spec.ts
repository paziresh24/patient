import { viewPageLink } from './viewPageLink';

// regression: کارتِ مرکز (type=center) slug ندارد؛ دکمهٔ «مشاهده صفحه» قبلاً به /dr/undefined می‌رفت (404).
describe('viewPageLink', () => {
  it('doctor card: goes to the doctor profile', () => {
    expect(viewPageLink({ slug: 'دکتر-الف' })).toBe('https://paziresh24.com/dr/دکتر-الف');
  });

  it('center card without slug: goes to the center page, never /dr/undefined', () => {
    const url = { destination: '/center/مرکز-پرتو-درمانی-شهید-رمضان-زاده-یزد-0/' };
    expect(viewPageLink({ slug: undefined, url })).toBe(url.destination);
  });

  it('keeps the same /center/https quirk the card title link handles', () => {
    expect(viewPageLink({ url: { destination: '/center/https://x.ir/a/' } })).toBe('https://x.ir/a');
  });

  it('nothing to link to: undefined', () => {
    expect(viewPageLink({})).toBeUndefined();
  });
});
