import { buildChatsWidget, buildDoctorDay, buildDoctorWidget, buildPatientChain, buildPatientWidget, pickNextBook, widgetHash } from './homeWidget';

const texts = (block: unknown): string[] => {
  const b = block as { text?: string; children?: unknown[] };
  return [...(b?.text ? [b.text] : []), ...(b?.children ?? []).flatMap(texts)];
};

test('doctor: today count, next appointment and an unread-chats chip that opens the chats', () => {
  const spec = buildDoctorWidget({ todayCount: 12, next: { time: '۱۰:۳۰', patient: 'علی رضایی' }, unreadChats: 3 });
  expect(spec.url).toBe('/apphome/');
  expect(texts(spec.views.medium)).toEqual(['امروز ۱۲ نوبت', 'بعدی: ۱۰:۳۰ — علی رضایی', '۳ پیام تازه']);
  expect(JSON.stringify(spec.views.small)).toContain('"url":"/_/chats/"');
});

test('doctor: no unread → no chip; unknown count → a dash, not zero', () => {
  const spec = buildDoctorWidget({ todayCount: null, next: null, unreadChats: 0 });
  expect(texts(spec.views.small)).toEqual(['نوبت‌های امروز', '—']);
  const none = buildDoctorWidget({ todayCount: 0, next: null, unreadChats: 0 });
  expect(texts(none.views.medium)).toEqual(['امروز نوبتی ندارید']);
  expect(texts(none.views.small)).toEqual(['نوبت‌های امروز', 'نوبتی نیست']);
  expect(texts(buildChatsWidget(0).views.small)).toEqual(['گفتگوها', 'پیام تازه‌ای نیست']);
  expect(texts(buildChatsWidget(5).views.medium)).toEqual(['گفتگوها', '۵ پیام خوانده‌نشده']);
});

test('patient: the earliest appointment ahead, skipping deleted, visited and past ones', () => {
  const now = 1_800_000_000;
  const books = [
    { from: now + 2 * 86400, book_status: 'not_visited', book_time_string: 'دیرتر' },
    { from: now + 3000, book_status: 'not_visited', delete: 1 },
    { from: now - 100, book_status: 'not_visited' },
    { from: now + 4000, book_status: 'visited' },
    { from: now + 5000, book_status: 'not_visited', book_time_string: 'فردا ۱۰:۳۰', doctor: { name: 'مریم', family: 'رضایی' }, center: { name: 'کلینیک ولیعصر' } },
  ];
  const next = pickNextBook(books, now);
  expect(next?.book_time_string).toBe('فردا ۱۰:۳۰');
  const spec = buildPatientWidget(next, now);
  expect(texts(spec.views.medium)).toEqual(['دکتر مریم رضایی', 'فردا ۱۰:۳۰', 'کلینیک ولیعصر']);
  expect(JSON.stringify(spec.views.medium)).toContain(`"until":${(now + 5000) * 1000}`);
  expect(JSON.stringify(buildPatientWidget(books[0] as never, now))).not.toContain('timer');
});

test('patient without an appointment: a way to find a doctor', () => {
  expect(pickNextBook(undefined)).toBeNull();
  const spec = buildPatientWidget(null);
  expect(texts(spec.views.medium)).toEqual(['نوبت فعالی ندارید', 'جستجوی پزشک']);
});

test('the hash follows the content', () => {
  const a = buildChatsWidget(1);
  expect(widgetHash(a)).toBe(widgetHash(buildChatsWidget(1)));
  expect(widgetHash(a)).not.toBe(widgetHash(buildChatsWidget(2)));
});

test('patient chain: each appointment gives way to the following one an hour after its time, then «no appointment»', () => {
  const now = 1_800_000_000;
  const books = [1, 2, 3, 4].map(i => ({ from: now + i * 1000, book_status: 'not_visited', book_time_string: `t${i}` }));
  const spec = buildPatientChain(books, now);
  const links: Array<{ expires?: number; first: string }> = [];
  for (let s: any = spec; s; s = s.after) links.push({ expires: s.expires, first: texts(s.views.medium)[1] ?? texts(s.views.medium)[0] });
  expect(links).toEqual([
    { expires: (now + 1000 + 3600) * 1000, first: 't1' },
    { expires: (now + 2000 + 3600) * 1000, first: 't2' },
    { expires: (now + 3000 + 3600) * 1000, first: 't3' },
    { expires: undefined, first: 'جستجوی پزشک' },
  ]);
  expect(buildPatientChain([], now).after).toBeUndefined();
});

test('doctor day: next appointments chained, ending at midnight', () => {
  const now = 1_800_000_000;
  const dayEnds = (now + 5000) * 1000;
  const items = [
    { from: now - 10, book_time_string: 'گذشته', patient_name: 'الف' },
    { from: now + 100, book_time_string: '۱۰:۰۰', patient_name: 'ب' },
    { from: now + 200, book_time_string: '۱۱:۰۰', patient_name: 'پ' },
  ];
  const spec = buildDoctorDay({ todayCount: 3, items, unreadChats: 0, dayEnds }, now);
  expect(spec.expires).toBe((now + 100) * 1000);
  expect(texts(spec.views.medium)).toContain('بعدی: ۱۰:۰۰ — ب');
  expect(spec.after?.expires).toBe((now + 200) * 1000);
  expect(texts(spec.after?.after?.views.medium)).toContain('نوبت دیگری نمانده');
  expect(spec.after?.after?.expires).toBe(dayEnds);
  expect(spec.after?.after?.after).toBeUndefined();
});
