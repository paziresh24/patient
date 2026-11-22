import type { DoctorPresenceState } from '@/modules/search/hooks/useDoctorPresence';
import { formatLastSeenTopTitle, TOP_TITLE_OPTIONAL_CLASS } from './topTitle';
import { onlineFirstTurn } from './firstTurn';

/**
 * منطقِ نشستنِ «حضورِ پزشک» روی کارتِ Plasmic — پورتِ بومیِ اسکریپتِ تزریقیِ قدیمی
 * (`hami.paziresh24.com/scripts/search-cards-presence.js`).
 *
 * چرا هنوز DOM را دست می‌زنیم: مارکاپِ کارت در `PlasmicProductCard` **تولیدشده** است و با هر
 * sync دوباره ساخته می‌شود؛ اگر متن را آن‌جا declarative رندر کنیم، اولین `plasmic-sync` پاکش
 * می‌کند. پس همان‌جا که کارت رندر شده، از داخلِ کامپوننتِ خودمان و **محدود به ریشه‌ی همان کارت**
 * اعمالش می‌کنیم — بدونِ `MutationObserver`ِ سراسری و بدونِ اسکنِ کلِ صفحه، برخلافِ اسکریپتِ قبلی.
 */

const LAST_SEEN_APPLIED = 'qcLastSeenApplied';
const LAST_SEEN_HIDDEN = 'qcLastSeenHidden';
const ONLINE_APPLIED = 'quickChatOnlineApplied';

/** متنِ `top_title`ی که این بج جایش می‌نشیند با «پاسخ» شروع می‌شود. */
const TOP_TITLE_NEEDLE = 'پاسخ';
const MESSENGER_ONLINE_TEXT = 'آنلاین در پیام رسان';

export function escapeHtml(text: string): string {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/**
 * بخشِ زمانیِ متن bold می‌شود و بقیه ساده می‌ماند — دقیقاً همان قالبی که کاربر امروز می‌بیند:
 * «**۳۷ دقیقه پیش** آنلاین بوده»، «**دیروز** ساعت …»، «**آنلاین در پیام رسان**».
 */
export function formatLastSeenHtml(lastSeen: string): string {
  const raw = String(lastSeen);

  if (raw.replace(/\s+/g, ' ').trim() === MESSENGER_ONLINE_TEXT) {
    return `<b>${escapeHtml(MESSENGER_ONLINE_TEXT)}</b>`;
  }

  if (!/پیش|دیروز/.test(raw)) return escapeHtml(raw);

  // Same one-line «برچسب: <b>مقدار</b>» shape as «اولین نوبت: …» next to it.
  return formatLastSeenTopTitle(escapeHtml(raw.replace(/\s+/g, ' ').trim()));
}

export function buildLastSeenBadgeHtml(lastSeen: string): string {
  return `<span dir="rtl">${formatLastSeenHtml(lastSeen)}</span>`;
}

/** گرهِ `top_title` که متنِ «پاسخ: …» را نگه می‌دارد — یا همان گرهی که قبلاً خودمان نوشته‌ایم. */
export function findLastSeenNode(card: HTMLElement): HTMLElement | null {
  const nodes = card.querySelectorAll<HTMLElement>("[class*='wab_expr_html_text']");

  for (const node of Array.from(nodes)) {
    const applied = node.dataset[LAST_SEEN_APPLIED];
    const hidden = node.dataset[LAST_SEEN_HIDDEN] === '1';
    const carriesTopTitle = (node.textContent || '').includes(TOP_TITLE_NEEDLE);

    if (carriesTopTitle || (applied != null && applied !== '') || hidden) return node;
  }

  return null;
}

function hideLastSeen(node: HTMLElement) {
  if (node.dataset[LAST_SEEN_HIDDEN] === '1') return;

  node.dataset[LAST_SEEN_HIDDEN] = '1';
  node.dataset[LAST_SEEN_APPLIED] = '';
  node.innerHTML = '';
  node.style.display = 'none';
}

function showLastSeen(node: HTMLElement, lastSeen: string) {
  if (node.dataset[LAST_SEEN_APPLIED] === lastSeen) return;

  node.dataset[LAST_SEEN_HIDDEN] = '';
  node.style.display = '';
  node.dataset[LAST_SEEN_APPLIED] = lastSeen;
  node.innerHTML = buildLastSeenBadgeHtml(lastSeen);
}

/** تیکِ آبیِ تأیید جای خود را به نقطه‌ی سبزِ «آنلاین در پیام‌رسان» می‌دهد. */
function applyOnlineIndicator(card: HTMLElement) {
  const badge = card.querySelector<SVGElement>("svg[class*='svgbadge_check']");
  if (!badge) return;
  if ((badge as unknown as HTMLElement).dataset[ONLINE_APPLIED]) return;

  (badge as unknown as HTMLElement).dataset[ONLINE_APPLIED] = '1';
  badge.innerHTML =
    '<circle cx="12.75" cy="12.75" r="7.2" fill="#22c55e"></circle>' +
    '<circle cx="12.75" cy="12.75" r="7.2" fill="none" stroke="#ffffff" stroke-width="1.8"></circle>';
}

/**
 * تا وقتی جوابِ سرور نرسیده (`resolved === false`) هیچ چیزی عوض نمی‌شود — نه متن پاک می‌شود نه
 * جایگزین. پزشکی که جوابش آمده و سابقه‌ای ندارد، آن خط را اصلاً نمی‌بیند (مثلِ امروز).
 */
export function applyDoctorPresence(card: HTMLElement | null, state: DoctorPresenceState, slug?: string | null): void {
  if (!card) return;

  // قراردادِ پایدارِ DOM برای مصرف‌کننده‌های بیرونی — تا کسی مجبور نباشد به نامِ کلاسِ
  // تولیدشده‌ی Plasmic قلاب شود، همان اشتباهی که اسکریپتِ قبلی کرد.
  if (slug && card.dataset.doctorSlug !== slug) card.dataset.doctorSlug = slug;

  if (!state.resolved) return;

  const { presence } = state;

  if (presence?.online) applyOnlineIndicator(card);

  const node = findLastSeenNode(card);
  if (!node) return;

  const lastSeen = typeof presence?.last_seen === 'string' ? presence.last_seen.trim() : '';

  if (lastSeen) {
    showLastSeen(node, lastSeen);
  } else if (!presence?.online) {
    hideLastSeen(node);
  }
}

const FIRST_TURN_APPLIED = 'firstTurnApplied';
const READY_TEXT = 'آماده شروع ویزیت';

/**
 * Today's card, everyone (Mohammad 2026-11-20, after Mr. Ghane told a doctor it «به زودی برای همه آپدیت خواهد شد»): the
 * online button's «پاسخ: …» becomes «اولین نوبت: …» from the earliest free online visit (`consult_freeturn`), exactly as on
 * the new card — «آماده شروع ویزیت» (green) within 15 minutes. No presence («آنلاین: … پیش») any more. Without a time,
 * search's own value stays, under the «اولین نوبت» label («آنلاین و آماده مشاوره» → «آماده شروع ویزیت»).
 * Applied after the card is drawn (the markup is Plasmic's, regenerated on every sync), like presence was.
 */
export function firstTurnTopTitleHtml(currentText: string, freeturn: unknown, nowMs: number): string | null {
  const text = currentText.replace(/\s+/g, ' ').trim();
  if (!text.includes(TOP_TITLE_NEEDLE)) return null;
  const searchValue = text.replace(/^[^:]*:\s*/, '').trim();
  const time = onlineFirstTurn(freeturn, nowMs);
  const ready = time === 'now' || (!time && /آنلاین و آماده مشاوره/.test(searchValue));
  if (ready) return `<span dir="rtl"><b style="color:#059669">${READY_TEXT}</b></span>`;
  const value = time ?? searchValue;
  if (!value) return null;
  return `<span dir="rtl"><span class="${TOP_TITLE_OPTIONAL_CLASS}">اولین </span>نوبت: <b>${escapeHtml(value)}</b></span>`;
}

export function applyFirstTurn(card: HTMLElement | null, freeturn: unknown, nowMs: number, slug?: string | null): void {
  if (!card) return;
  if (slug && card.dataset.doctorSlug !== slug) card.dataset.doctorSlug = slug;
  const nodes = card.querySelectorAll<HTMLElement>("[class*='wab_expr_html_text']");
  for (const node of Array.from(nodes)) {
    // search's own text while it is there (also new props on a reused node); our written text never carries «پاسخ»
    const live = node.textContent || '';
    const done = node.dataset[FIRST_TURN_APPLIED];
    const source = live.includes(TOP_TITLE_NEEDLE) ? live : done || '';
    if (!source.includes(TOP_TITLE_NEEDLE)) continue;
    const html = firstTurnTopTitleHtml(source, freeturn, nowMs);
    if (!html) return;
    node.dataset[FIRST_TURN_APPLIED] = source;
    if (node.innerHTML !== html) node.innerHTML = html;
    return;
  }
}
