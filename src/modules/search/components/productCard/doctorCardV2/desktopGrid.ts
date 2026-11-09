/**
 * محمد 2026-11-09: «توی صفحه های دستاپ دوتا پروفایل و کادر پروفایل کامل رو به صورت مربعی بزار کنار هم یعنی هر ردیف 2 تا پزشک».
 *
 * فقط در مرورگری که کارتِ تازه را روشن کرده (این فایل در chunkِ کارتِ تازه است و برای بقیه بارگیری نمی‌شود): در دسکتاپ
 * (≥768px) فهرستِ نتایج دوستونه می‌شود. هر ردیفِ فهرست که کارتِ تازه ندارد (کارتِ قبلی، کارتِ پیشنهادی، چت‌بات، جانگهدار)
 * تمام‌عرض می‌ماند؛ ترتیبِ نتایج عوض نمی‌شود (بی `dense`).
 */
export const DESKTOP_GRID_STYLE_ID = 'doctor-card-v2-desktop-grid';

// Plasmic در صفحه‌ی واقعی `data-plasmic-name` را در DOM نمی‌گذارد (روی سایت دیده شد، 2026-11-09)؛ فقط کلاسِ CSS-moduleِ
// خوانا می‌ماند: `PlasmicSearchResults_resultCardsVerticalStack2__<hash>`.
const LIST = '[class*="PlasmicSearchResults_resultCardsVerticalStack2"]:has([data-doctor-card-v2])';

export const DESKTOP_GRID_CSS = `@media (min-width: 768px) {
${LIST} { display: grid !important; grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: 12px; row-gap: 12px; align-items: stretch !important; }
${LIST} > * { grid-column: 1 / -1; min-width: 0; }
${LIST} > :has([data-doctor-card-v2]) { grid-column: auto; align-items: stretch !important; }
${LIST} > :has([data-doctor-card-v2]) > * { flex: 1 1 auto; }
${LIST} [data-doctor-card-v2] { margin-top: 0; margin-bottom: 0; }
}`;

/** Adds the grid rule to the page once; a no-op on the server and when it is already there. */
export const ensureDesktopGrid = (doc: Document | undefined = typeof document === 'undefined' ? undefined : document) => {
  if (!doc || doc.getElementById(DESKTOP_GRID_STYLE_ID)) return;
  const el = doc.createElement('style');
  el.id = DESKTOP_GRID_STYLE_ID;
  el.textContent = DESKTOP_GRID_CSS;
  doc.head.appendChild(el);
};
