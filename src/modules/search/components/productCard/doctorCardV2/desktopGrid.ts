/**
 * محمد 2026-11-10: «دیزاین رو به همون یه کارت در هر ردیف … فقط عرض‌ها کمتر بشه یعنی تو زوم ۱۰۰ و نرمال فضای خالی داشته باشیم».
 * (جایگزینِ دوستونه‌ی 2026-11-09؛ محمد 2026-11-10 از میانِ چند نسخه همین را برای هر دو طرح انتخاب کرد: «همان که روی سایت می‌رود».)
 *
 * فقط در مرورگری که کارتِ تازه را روشن کرده (این فایل در chunkِ کارتِ تازه است و برای بقیه بارگیری نمی‌شود): در دسکتاپ
 * (≥768px) فهرستِ نتایج تک‌ستونه می‌ماند ولی باریک‌تر، چسبیده به سمتِ فیلترها (راست؛ محمد 2026-11-10: «کارت‌ها اومدن وسطِ صفحه
 * بیخودی، باید حداقل برن اون نزدیکِ فیلترها»)؛ فضای خالی سمتِ چپ می‌ماند. همه‌ی ردیف‌های همان
 * فهرست (کارتِ قبلی، پیشنهادی، جانگهدار) هم همان عرض را می‌گیرند تا لبه‌ها یک‌خط بمانند؛ ترتیبِ نتایج عوض نمی‌شود.
 */
import { DESK_COLS_QUERY } from './experiment';

export const DESKTOP_GRID_STYLE_ID = 'doctor-card-v2-desktop-grid';

// Plasmic در صفحه‌ی واقعی `data-plasmic-name` را در DOM نمی‌گذارد (روی سایت دیده شد، 2026-11-09)؛ فقط کلاسِ CSS-moduleِ
// خوانا می‌ماند: `PlasmicSearchResults_resultCardsVerticalStack2__<hash>`.
// a two-card page showing today's card (whole-platform mode, logged out, desktop: `data-dcard-dual="d"`) keeps today's layout:
// its hidden design cards must not turn this layout on
const NOT_DUAL_D = 'html:not([data-dcard-dual="d"]) ';
const LIST = `${NOT_DUAL_D}[class*="PlasmicSearchResults_resultCardsVerticalStack2"]:has([data-doctor-card-v2])`;
// the promoted «پیشنهاد ویزیت آنلاین» card sits above the list in its own stack: same width, so its edges line up
const TOP = `${NOT_DUAL_D}[class*="PlasmicSearchResults_topSuggestedCardVerticalStack"]:has([data-doctor-card-v2])`;

/**
 * Width of the list on desktop; the site's results column is ~884px wide at 1280. 700 → 820 on 2026-11-11 for the two
 * desktop designs (doctorCardV2.tsx `desktopLayoutFor`): two boxes of ~390px side by side, or a 340px box column beside the profile.
 */
export const DESKTOP_LIST_MAX = 820;

/**
 * The desktop «columns» layout of «زیرِ هم» (owner 2026-11-22/23): no max width, so the cards' edges line up with the logo and
 * the login button. Only a list holding such a card (`data-dcard-cols`, drawn by the server) on a real desktop
 * at least 1024px wide (`DESK_COLS_QUERY`, the same query as the card's own `desk:` CSS): the other designs keep their 820px list, and a tablet
 * without a mouse keeps the phone card at 820px as before.
 */
export const DESKTOP_LIST_MAX_BUTTONS: number | null = null;
const BUTTONS = '[data-dcard-cols]';

/**
 * The results column (the page's `flex flex-col w-full`, a flex item of the row beside the filters) shrinks to its share:
 * without `min-width: 0` a long one-line address (truncated, with a title) made it wider than the page, so a 1366px desktop
 * scrolled sideways by ~100px and the logo was cut (owner 2026-11-22, the «buttons» list with no max width).
 */
const COLUMN = `${NOT_DUAL_D}div:has(> div > [class*="PlasmicSearchResults_resultCardsVerticalStack2"] [data-doctor-card-v2])`;

export const DESKTOP_GRID_CSS = `@media (min-width: 768px) {
${COLUMN} { min-width: 0; }
${LIST}, ${TOP} { width: 100%; max-width: ${DESKTOP_LIST_MAX}px; margin-right: 0 !important; margin-left: auto !important; }
${LIST} { row-gap: 14px; }
${LIST} > *, ${TOP} > * { width: 100%; min-width: 0; }
${LIST} [data-doctor-card-v2], ${TOP} [data-doctor-card-v2] { margin-top: 0; margin-bottom: 0; }
}
@media ${DESK_COLS_QUERY} {
${LIST}:has(${BUTTONS}), ${TOP}:has(${BUTTONS}) { max-width: ${DESKTOP_LIST_MAX_BUTTONS == null ? 'none' : `${DESKTOP_LIST_MAX_BUTTONS}px`}; }
}`;

/** Adds the grid rule to the page once; a no-op on the server and when it is already there. */
export const ensureDesktopGrid = (doc: Document | undefined = typeof document === 'undefined' ? undefined : document) => {
  if (!doc || doc.getElementById(DESKTOP_GRID_STYLE_ID)) return;
  const el = doc.createElement('style');
  el.id = DESKTOP_GRID_STYLE_ID;
  el.textContent = DESKTOP_GRID_CSS;
  doc.head.appendChild(el);
};
