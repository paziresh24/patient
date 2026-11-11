/**
 * The two markers the pre-paint script reads for `dcard_gb` (gbSticky.spec.ts): when the server drew a GrowthBook page,
 * and «GrowthBook decided out» for a request still carrying the cookie. Nobody else's page gets either.
 */
import React from 'react';
import { CardExperimentPrePaint, CardSsrContext, type CardSsr } from './cardExperimentClient';
import { CARD_SSR_AT_ATTR, CARD_SSR_GB_ATTR, CARD_SSR_PRINT_ATTR } from './experiment';

Object.assign(global, { TextEncoder: require('util').TextEncoder, TextDecoder: require('util').TextDecoder });
const { renderToString } = require('react-dom/server') as typeof import('react-dom/server');

const gbPage: CardSsr = {
  arm: 'design2',
  qa: false,
  risman: {},
  factorModalSlugs: [],
  phoneCall: {},
  presence: {},
  gb: true,
  uid: '123',
  gbPrint: 'abc123',
  gbInfo: { experiment: null, variation: null, hash: null, meMs: 20, drawnAt: 1794336000000 },
};
const draw = (ssr: CardSsr | null) =>
  renderToString(
    <CardSsrContext.Provider value={ssr}>
      <CardExperimentPrePaint />
    </CardSsrContext.Provider>,
  ).replace(/<script>[\s\S]*?<\/script>/g, ''); // the markers only (the script's own text names them too)

describe('pre-paint markers for the kept GrowthBook arm', () => {
  it('a GrowthBook page carries when and for whom the server drew it', () => {
    const html = draw(gbPage);
    expect(html).toContain(`${CARD_SSR_GB_ATTR}=""`);
    expect(html).toContain(`${CARD_SSR_AT_ATTR}="1794336000000"`);
    expect(html).toContain(`${CARD_SSR_PRINT_ATTR}="abc123"`);
  });

  it('a QA page carries neither', () => {
    const html = draw({ ...gbPage, gb: undefined, gbInfo: undefined, gbPrint: undefined, qa: true });
    expect(html).not.toContain(CARD_SSR_AT_ATTR);
    expect(html).not.toContain(CARD_SSR_PRINT_ATTR);
  });

  it('everyone else: no marker at all, as before', () => {
    const html = draw(null);
    expect(html).not.toContain(CARD_SSR_AT_ATTR);
    expect(html).not.toContain(CARD_SSR_PRINT_ATTR);
    expect(html).not.toContain('data-dcard-ssr=');
  });
});
