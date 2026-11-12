import type { Resolution } from '../engine/resolve';

/** What the smart 404 page says per scenario and where its one clear way on leads (pure; no React). */

/** «دکتر X» as the page should say it (the hit's own name when we have the doctor, else the name read from the address) */
export const doctorName = (resolution: Resolution): string => {
  const name = (resolution.name ?? '').trim();
  // a latin or empty slug names nobody we can show: never « این‌جاست» or «صفحه  پیدا نشد»
  if (!name || /^[a-z0-9 ]+$/i.test(name)) return resolution.parsed.kind === 'center' ? 'این مرکز' : 'این پزشک';
  return name.startsWith('دکتر') || resolution.parsed.kind === 'center' ? name : `دکتر ${name}`;
};

/** where the one clear way forward of a scenario goes (none where the cards or the search box are the way) */
export const primaryAction = (resolution: Resolution): { text: string; href: string } | undefined => {
  const { scenario, parsed, sections, actions } = resolution;
  const specialty = parsed.specialty?.name;
  const city = parsed.city?.name;
  const alternatives = sections.find(section => section.id === 'alternatives');
  const online = sections.find(section => section.id === 'online');
  // a removed doctor: their specialty in their city first, online visit of it when the city has nobody
  if (scenario === 'doctor_deleted') {
    const first = alternatives ?? online;
    return first?.more && first.title ? { text: first.title, href: first.more.href } : undefined;
  }
  if (scenario === 'doctor_gone_alternatives' && alternatives?.more)
    return { text: `پزشکان ${specialty}${city ? ` در ${city}` : ''}`, href: alternatives.more.href };
  if (scenario === 'doctor_gone_no_local' && online?.more) return { text: `ویزیت آنلاین ${specialty}`, href: online.more.href };
  if (scenario === 'center_gone') return actions.find(link => link.href.includes('result_type'));
  if (scenario === 'search_fix') return actions[0];
  if (scenario === 'appointment') return { text: 'نوبت‌های من', href: '/patient/appointments/' };
  // the site named the office's doctor but the search did not bring the card: its page is the one way on
  if (scenario === 'doctor_office' && !sections.length && actions[0]) return actions[0];
  return undefined;
};

/** Title and one line per scenario. Only what the page knows: a namesake is asked about, never «moved». */
export const copyOf = (resolution: Resolution, variant: 'a' | 'b'): { label: string; title: string; line?: string } => {
  const name = doctorName(resolution);
  const { scenario, parsed, sections } = resolution;
  const specialty = parsed.specialty?.name;
  const city = parsed.city?.name;
  const near = sections.some(section => section.id === 'homonyms') && resolution.title.startsWith('منظورتان');
  const notFound = 'صفحه پیدا نشد';
  switch (scenario) {
    case 'doctor_office':
      return { label: 'آدرس مطب عوض شده', title: variant === 'a' ? `صفحه ${name} این‌جاست` : `صفحه ${name}`, line: 'آدرس، تلفن و نوبت این مطب در صفحه خود پزشک است.' };
    case 'doctor_moved':
      return { label: notFound, title: `${name} را می‌خواستید؟`, line: 'این صفحه دیگر نیست؛ پزشکی با همین نام در پذیرش۲۴ هست.' };
    case 'doctor_homonyms':
      return near
        ? { label: notFound, title: 'منظورتان یکی از این پزشکان است؟', line: 'پزشکانی با نامِ نزدیک پیدا کردیم.' }
        : { label: notFound, title: `کدام ${name}؟`, line: 'چند پزشک با این نام در پذیرش۲۴ هستند.' };
    case 'doctor_gone_alternatives':
      return { label: notFound, title: `صفحه ${name} پیدا نشد`, line: `می‌توانید پزشکان ${specialty}${city ? ` در ${city}` : ''} را ببینید.` };
    case 'doctor_gone_no_local':
      return { label: notFound, title: `صفحه ${name} پیدا نشد`, line: `می‌توانید ویزیت آنلاین ${specialty} را ببینید.` };
    case 'doctor_deleted':
      // the button under it says where to go («پزشکان پوست و مو در تهران»): the line only says who and what
      return variant === 'a'
        ? { label: 'صفحه برداشته شده', title: `صفحه ${name} برداشته شده است`, line: `${resolution.known?.specialty} بودند و دیگر در پذیرش۲۴ صفحه ندارند.` }
        : { label: 'صفحه برداشته شده', title: `${name} · ${resolution.known?.specialty}` };
    case 'doctor_gone_unknown':
      return variant === 'a'
        ? { label: notFound, title: `صفحه ${name} پیدا نشد`, line: 'نام پزشک را جستجو کنید.' }
        : { label: notFound, title: name === 'این پزشک' ? 'پزشک را جستجو کنید' : `${name} را جستجو کنید` };
    case 'center_moved':
      return { label: notFound, title: `${name} را می‌خواستید؟`, line: 'این صفحه دیگر نیست؛ مرکزی با همین نام در پذیرش۲۴ هست.' };
    case 'center_gone':
      return variant === 'a'
        ? { label: notFound, title: 'صفحه این مرکز پیدا نشد', line: city ? `می‌توانید مراکز درمانی ${city} را ببینید.` : 'نام مرکز را جستجو کنید.' }
        : { label: notFound, title: 'مرکز را جستجو کنید' };
    case 'search_fix':
      return { label: 'این جستجو پیدا نشد', title: variant === 'a' ? 'این جستجو پیدا نشد' : 'شاید این را می‌خواستید', line: variant === 'a' ? 'صفحه نزدیک به آن:' : undefined };
    case 'appointment':
      return { label: 'لینک نوبت باز نشد', title: variant === 'a' ? 'این لینک نوبت باز نشد' : 'نوبت‌هایتان این‌جاست', line: variant === 'a' ? 'نوبت‌هایی که از پذیرش۲۴ گرفته‌اید در «نوبت‌های من» است.' : undefined };
    default:
      return variant === 'a'
        ? { label: notFound, title: notFound, line: 'آدرس را بررسی کنید یا جستجو کنید.' }
        : { label: notFound, title: 'دنبال چه می‌گردید؟' };
  }
};

