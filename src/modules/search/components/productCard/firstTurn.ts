/**
 * «اولین نوبت: …» of the online box, shared by the new card (doctorCardV2) and today's card (doctorPresence) — a light
 * module of its own so today's card does not pull the new card's code into its bundle.
 */
const FA_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
const toFaDigits = (value: string) => value.replace(/\d/g, d => FA_DIGITS[Number(d)]);

/** Tehran wall clock of `ms`: { day: «2026-11-15», hour, minute } (the site's own zone, whatever the phone's). */
const tehranClock = (ms: number) => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tehran',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(ms));
  const get = (type: string) => parts.find(p => p.type === type)?.value ?? '';
  return { day: `${get('year')}-${get('month')}-${get('day')}`, hour: Number(get('hour')), minute: get('minute') };
};

/**
 * The online box's «اولین نوبت: …» from the earliest free online visit (Mohammad 2026-11-15: «اولین نوبت : تا نیم ساعت دیگر
 * … تا 1 ساعت دیگر … تا 2 ساعت دیگر … بعدشم که ساعت میزنیم … فردا ساعت 15»). `'now'` = bookable within 15 minutes (the green «آماده شروع ویزیت»);
 * null = no time. The time is the one search already builds «پاسخ: …» from (`consult_freeturn`, real slots in production).
 */
export const onlineFirstTurn = (freeturn: unknown, nowMs: number): string | null => {
  const at = Number(freeturn) * 1000;
  if (!(at > 0)) return null;
  const minutes = (at - nowMs) / 60000;
  // older than search's own «ready now» window (90 minutes): no time of ours, search's own text decides
  if (minutes < -90) return null;
  if (minutes <= 15) return 'now';
  if (minutes <= 30) return 'تا نیم ساعت دیگر';
  if (minutes <= 60) return 'تا ۱ ساعت دیگر';
  if (minutes <= 120) return 'تا ۲ ساعت دیگر';
  const turn = tehranClock(at);
  const clock = toFaDigits(turn.minute === '00' ? String(turn.hour) : `${turn.hour}:${turn.minute}`);
  if (turn.day === tehranClock(nowMs).day) return `امروز ساعت ${clock}`;
  if (turn.day === tehranClock(nowMs + 24 * 3600 * 1000).day) return `فردا ساعت ${clock}`;
  const date = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { day: 'numeric', month: 'long', timeZone: 'Asia/Tehran' }).format(at);
  return `${date} ساعت ${clock}`;
};

