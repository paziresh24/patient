/**
 * Date of birth of the person a visit is for: the insurance inquiry returns it (Gregorian, `YYYY-MM-DD`); the booking step asks
 * for it as a Persian date (`1372/12/03`) when it is missing. Age goes to Luthuli as `patient_age` — doctors with age rules
 * (e.g. «زیر ۱۵ سال · تامین») price by it.
 */
const div = (a: number, b: number) => Math.trunc(a / b);

/** Persian (Jalali) date ⇒ Gregorian [y, m, d] (the jalaali algorithm, valid for 1–3177 AP) */
export function jalaliToGregorian(jy: number, jm: number, jd: number): [number, number, number] {
  const breaks = [-61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456, 3178];
  const gy0 = jy + 621;
  let leapJ = -14;
  let jp = breaks[0];
  let jump = 0;
  for (let i = 1; i < breaks.length; i++) {
    const jmBreak = breaks[i];
    jump = jmBreak - jp;
    if (jy < jmBreak) break;
    leapJ = leapJ + div(jump, 33) * 8 + div(jump % 33, 4);
    jp = jmBreak;
  }
  let n = jy - jp;
  leapJ = leapJ + div(n, 33) * 8 + div((n % 33) + 3, 4);
  if (jump % 33 === 4 && jump - n === 4) leapJ += 1;
  const leapG = div(gy0, 4) - div((div(gy0, 100) + 1) * 3, 4) - 150;
  const march = 20 + leapJ - leapG;
  const g2d = (gy: number, gm: number, gd: number) => {
    let d = div((gy + div(gm - 8, 6) + 100100) * 1461, 4) + div(153 * ((gm + 9) % 12) + 2, 5) + gd - 34840408;
    d = d - div(div(gy + 100100 + div(gm - 8, 6), 100) * 3, 4) + 752;
    return d;
  };
  const jdn = g2d(gy0, 3, march) + (jm - 1) * 31 - div(jm, 7) * (jm - 7) + jd - 1;
  let j = 4 * jdn + 139361631;
  j = j + div(div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
  const i2 = div(j % 1461, 4) * 5 + 308;
  const gd = div(i2 % 153, 5) + 1;
  const gm = (div(i2, 153) % 12) + 1;
  const gy = div(j, 1461) - 100100 + div(8 - gm, 6);
  n = 0;
  return [gy, gm, gd];
}

const toLatin = (s: string) => s.replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));

/** a typed Persian date (۱۳۷۲/۱۲/۰۳ or 1372/12/3) ⇒ `YYYY-MM-DD`, or undefined when it is not a real past date */
export function persianToIso(raw: string, today = new Date()): string | undefined {
  const m = toLatin(String(raw ?? '')).trim().match(/^(1[2-4]\d\d)\/(\d{1,2})\/(\d{1,2})$/);
  if (!m) return undefined;
  const [jy, jm, jd] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (jm < 1 || jm > 12 || jd < 1 || jd > (jm <= 6 ? 31 : jm < 12 ? 30 : 30)) return undefined;
  const [gy, gm, gd] = jalaliToGregorian(jy, jm, jd);
  const iso = `${gy}-${String(gm).padStart(2, '0')}-${String(gd).padStart(2, '0')}`;
  return new Date(`${iso}T00:00:00Z`) > today ? undefined : iso;
}

/** whatever a source gives (ISO from the inquiry, a Persian date from the account) ⇒ `YYYY-MM-DD` */
export function normaliseBirth(raw: unknown): string | undefined {
  const s = toLatin(String(raw ?? '')).trim();
  const iso = s.match(/^(19|20)\d\d-\d\d-\d\d/);
  if (iso) return iso[0];
  return persianToIso(s);
}

/** full years at `today` */
export function ageFrom(isoBirth?: string, today = new Date()): number | undefined {
  const m = String(isoBirth ?? '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return undefined;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  let age = today.getUTCFullYear() - y;
  if (today.getUTCMonth() + 1 < mo || (today.getUTCMonth() + 1 === mo && today.getUTCDate() < d)) age -= 1;
  return age >= 0 && age <= 150 ? age : undefined;
}

/** `YYYY-MM-DD` ⇒ «۱۳۷۲/۱۲/۰۳» */
export function isoToPersianText(iso?: string): string {
  if (!iso) return '';
  const d = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return '';
  const parts = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'UTC' }).formatToParts(d);
  const get = (t: string) => parts.find(p => p.type === t)?.value ?? '';
  return `${get('year')}/${get('month')}/${get('day')}`;
}
