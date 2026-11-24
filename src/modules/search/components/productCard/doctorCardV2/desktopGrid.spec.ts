import { DESKTOP_GRID_CSS, DESKTOP_GRID_STYLE_ID, DESKTOP_LIST_MAX, DESKTOP_LIST_MAX_BUTTONS, ensureDesktopGrid } from './desktopGrid';

describe('desktop list of the new card: one per row, narrower, next to the filters', () => {
  afterEach(() => document.getElementById(DESKTOP_GRID_STYLE_ID)?.remove());

  it('adds the rule once, however many cards mount', () => {
    ensureDesktopGrid();
    ensureDesktopGrid();
    expect(document.querySelectorAll(`#${DESKTOP_GRID_STYLE_ID}`)).toHaveLength(1);
  });

  it('only touches desktop, only a results list that holds a new card, and never reorders results', () => {
    expect(DESKTOP_GRID_CSS.startsWith('@media (min-width: 768px)')).toBe(true);
    expect(DESKTOP_GRID_CSS).toContain('[class*="PlasmicSearchResults_resultCardsVerticalStack2"]:has([data-doctor-card-v2])');
    expect(DESKTOP_GRID_CSS).not.toMatch(/dense|order\s*:/);
    // one card per row (no grid), narrower than the ~884px results column, centred: white space on both sides at 100%
    expect(DESKTOP_GRID_CSS).toContain('[class*="PlasmicSearchResults_topSuggestedCardVerticalStack"]:has([data-doctor-card-v2])');
    expect(DESKTOP_GRID_CSS).not.toMatch(/display:\s*grid|grid-template-columns|zoom|data-dcard-desk/);
    expect(DESKTOP_GRID_CSS).toContain(`max-width: ${DESKTOP_LIST_MAX}px`);
    expect(DESKTOP_LIST_MAX).toBeLessThan(884);
    // next to the filters (right, RTL), not centred (Mohammad 2026-11-10)
    expect(DESKTOP_GRID_CSS).toMatch(/margin-right: 0 !important; margin-left: auto !important/);
  });

  it('desktop columns layout: no max width, so card edges line up with the logo and the login button; only for lists that drew it', () => {
    expect(DESKTOP_LIST_MAX_BUTTONS).toBeNull();
    expect(DESKTOP_GRID_CSS).toMatch(/:has\(\[data-dcard-cols\]\)[^{]*\{ max-width: none; \}/);
    // only on a real desktop (a tablet without a mouse keeps 820px with the phone card)
    expect(DESKTOP_GRID_CSS).toContain('@media (min-width: 1024px) and (hover: hover) and (pointer: fine) {');
    // the other designs keep their 820px list
    expect(DESKTOP_GRID_CSS).toContain(`max-width: ${DESKTOP_LIST_MAX}px`);
  });

  it('the results column may shrink below its content (min-width: 0): a long address never makes the page scroll sideways', () => {
    expect(DESKTOP_GRID_CSS).toContain(
      'div:has(> div > [class*="PlasmicSearchResults_resultCardsVerticalStack2"] [data-doctor-card-v2]) { min-width: 0; }',
    );
    // the two-card page that shows today's card keeps today's layout
    expect(DESKTOP_GRID_CSS).toContain('html:not([data-dcard-dual="d"]) div:has(');
  });
});

describe('the card CSS and the list CSS use one desktop query', () => {
  it('tailwind.config.js `desk:` = DESK_COLS_QUERY', () => {
    const fs = require('fs') as typeof import('fs');
    const path = require('path') as typeof import('path');
    const { DESK_COLS_QUERY } = jest.requireActual('./experiment') as typeof import('./experiment');
    const config = fs.readFileSync(path.join(__dirname, '../../../../../../tailwind.config.js'), 'utf8');
    expect(config).toContain(`addVariant('desk', '@media ${DESK_COLS_QUERY} { &:is([data-dcard-cols], [data-dcard-cols] *) }')`);
    expect(DESKTOP_GRID_CSS).toContain(`@media ${DESK_COLS_QUERY} {`);
  });
});
