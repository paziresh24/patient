/**
 * The closed search box must look exactly like the Plasmic one it stands in for (docs/performance.md §۳.۲۳):
 * the same elements, nesting, attributes and class names — every CSS module is mocked so a class carries the
 * file it came from (`PlasmicSearchInput.module.css:freeBox__mYtRl`), which proves both read the same rule.
 */
import { TextEncoder, TextDecoder } from 'util';
(global as any).TextEncoder = TextEncoder;
(global as any).TextDecoder = TextDecoder;
import { render } from '@testing-library/react';

function mockCssModule(file: string) {
  return new Proxy({}, { get: (_t, key) => (key === '__esModule' ? false : typeof key === 'string' ? `${file}:${key}` : undefined) });
}
jest.mock('.plasmic/plasmic/fragment_design_system/plasmic.module.css', () => mockCssModule('plasmic.module.css'));
jest.mock('.plasmic/plasmic/paziresh_24_search/PlasmicSearch.module.css', () => mockCssModule('PlasmicSearch.module.css'));
jest.mock('.plasmic/plasmic/paziresh_24_search/PlasmicSearchInput.module.css', () => mockCssModule('PlasmicSearchInput.module.css'));
jest.mock('.plasmic/plasmic/paziresh_24_search/PlasmicSearchTextInput.module.css', () =>
  mockCssModule('PlasmicSearchTextInput.module.css'),
);

let mockScreen: string[] = [];
let mockNewHome = false;
let mockPathname = '/';
jest.mock('.plasmic/plasmic/fragment_icons/PlasmicGlobalVariant__Screen', () => ({ useScreenVariants: () => mockScreen }));
jest.mock('next/config', () => () => ({ publicRuntimeConfig: {}, serverRuntimeConfig: {} }));
jest.mock('next/router', () => ({
  useRouter: () => ({ push: jest.fn(), query: {}, asPath: mockPathname, pathname: mockPathname, isReady: true }),
}));
jest.mock('@growthbook/growthbook-react', () => ({
  ...jest.requireActual('@growthbook/growthbook-react'),
  useFeatureIsOn: (name: string) => (name === 'apphome::new-home' ? mockNewHome : false),
}));

// eslint-disable-next-line import/first
import { DataProvider } from '@plasmicapp/host';
// eslint-disable-next-line import/first
import PlasmicSearchTyped from '.plasmic/plasmic/paziresh_24_search/PlasmicSearch';
// eslint-disable-next-line import/first
import { SearchBoxFacade } from './searchBoxFacade';

const { renderToString } = require('react-dom/server');
// Fragment2 passes the `data-fragment-*` attributes the generated props type does not list.
const PlasmicSearch = PlasmicSearchTyped as any;

const fragmentAttrs = {
  'data-fragment-component-id': 'd_qMEJ14UZf0',
  'data-fragment-project-id': 'sMdpLWyxbzDCruwMRffW2m',
  'data-fragment-component': 'SearchInput',
};
const city = { id: '-1', name: 'همه شهر ها', en_slug: 'ir', province_id: '-1', is_aroundme: false };

type Case = {
  defaultValue?: string;
  isAroundMe?: boolean;
  searchPlaceholder?: string;
  searchPlaceholderAnimated?: boolean;
  searchPlaceholderLeaving?: boolean;
  hasOverlay?: boolean;
};
const cases: Array<[string, Case]> = [
  ['empty', {}],
  ['with a text (recent search / URL text)', { defaultValue: 'درد قفسه سینه' }],
  ['around me', { isAroundMe: true }],
  ['page hint', { searchPlaceholder: 'جستجو در پذیرش۲۴' }],
  ['animated hint', { searchPlaceholder: 'متخصص قلب', searchPlaceholderAnimated: true }],
  ['animated hint leaving', { searchPlaceholder: 'متخصص قلب', searchPlaceholderAnimated: true, searchPlaceholderLeaving: true }],
  ['overlay variant', { hasOverlay: true }],
];

const plasmic = (c: Case) => (
  <DataProvider name="Growthbook" data={{ isReady: false, features: {}, attributes: {} }}>
    <PlasmicSearch {...fragmentAttrs} selectedCity={city} isFocus={false} {...c} />
  </DataProvider>
);
const facade = (c: Case) => <SearchBoxFacade {...fragmentAttrs} selectedCity={city} onWarm={() => {}} onIntent={() => {}} {...c} />;

/** Class order inside one attribute does not change a style; everything else must be identical. */
/** The facade marks itself with `data-search-facade` (no style reads it). */
const withoutMarker = (html: string) => html.replace(' data-search-facade=""', '');
const normalize = (html: string) =>
  html.replace(/class="([^"]*)"/g, (_m, c: string) => `class="${c.split(/\s+/).filter(Boolean).sort().join(' ')}"`);

describe.each([
  ['desktop', [] as string[]],
  ['mobile', ['mobileOnly']],
])('closed search box facade = Plasmic box (%s)', (_name, screen) => {
  beforeEach(() => {
    mockScreen = screen;
    mockNewHome = false;
    mockPathname = '/';
  });

  it.each(cases)('%s', (_label, c) => {
    const expected = render(plasmic(c)).container.innerHTML;
    const actual = withoutMarker(render(facade(c)).container.innerHTML);
    expect(normalize(actual)).toBe(normalize(expected));
  });

  it.each(cases)('app home layout: %s', (_label, c) => {
    mockNewHome = true;
    mockPathname = '/apphome';
    const expected = render(plasmic(c)).container.innerHTML;
    const actual = withoutMarker(render(facade(c)).container.innerHTML);
    expect(normalize(actual)).toBe(normalize(expected));
  });
});

describe('server HTML', () => {
  it('is the same as the Plasmic box (desktop tree, as the server renders it), class order included', () => {
    mockScreen = [];
    for (const [, c] of cases) {
      if (c.defaultValue) continue; // the Plasmic box fills its text only after mount (an effect); the facade at once
      expect(withoutMarker(renderToString(facade(c)))).toBe(renderToString(plasmic(c)));
    }
  });
});
