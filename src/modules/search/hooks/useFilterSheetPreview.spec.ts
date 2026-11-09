import { FILTER_SHEET_PARAM, isFilterSheetPreviewOn } from './useFilterSheetPreview';

const setUrl = (qs: string) => window.history.pushState({}, '', `/s/tehran/${qs}`);
const reset = () => {
  window.localStorage.clear();
  document.cookie = `${FILTER_SHEET_PARAM}=; path=/; max-age=0`;
  document.cookie = 'visit_price_preview=; path=/; max-age=0';
};

describe('isFilterSheetPreviewOn', () => {
  beforeEach(() => {
    reset();
    setUrl('');
  });

  it('is off by default', () => {
    expect(isFilterSheetPreviewOn()).toBe(false);
  });

  it('the existing preview links never turn it on', () => {
    setUrl('?visit_price_preview=1&doctor_card_v2=2');
    expect(isFilterSheetPreviewOn()).toBe(false);
  });

  it('turns on with its own param and stays on without it', () => {
    setUrl(`?${FILTER_SHEET_PARAM}=1`);
    expect(isFilterSheetPreviewOn()).toBe(true);
    setUrl('');
    expect(isFilterSheetPreviewOn()).toBe(true);
  });

  it('turns off with =0', () => {
    setUrl(`?${FILTER_SHEET_PARAM}=1`);
    isFilterSheetPreviewOn();
    setUrl(`?${FILTER_SHEET_PARAM}=0`);
    expect(isFilterSheetPreviewOn()).toBe(false);
    setUrl('');
    expect(isFilterSheetPreviewOn()).toBe(false);
  });
});
