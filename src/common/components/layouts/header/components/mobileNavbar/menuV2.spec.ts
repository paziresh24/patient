import { MENU_V2_KEY, readMenuV2Preview } from './menuV2';

const setUrl = (search: string) => window.history.pushState({}, '', `/${search}`);

describe('readMenuV2Preview', () => {
  beforeEach(() => {
    window.localStorage.clear();
    setUrl('');
  });

  it('is off for everyone by default', () => {
    expect(readMenuV2Preview()).toBe(false);
  });

  it('turns on with ?menu_v2_navid=1 and is remembered on the next page without the query', () => {
    setUrl('?menu_v2_navid=1');
    expect(readMenuV2Preview()).toBe(true);
    setUrl('');
    expect(readMenuV2Preview()).toBe(true);
  });

  it('?menu_v2_navid=0 forgets it', () => {
    window.localStorage.setItem(MENU_V2_KEY, '1');
    setUrl('?menu_v2_navid=0');
    expect(readMenuV2Preview()).toBe(false);
    setUrl('');
    expect(readMenuV2Preview()).toBe(false);
  });

  it('ignores any other value', () => {
    setUrl('?menu_v2_navid=true');
    expect(readMenuV2Preview()).toBe(false);
  });
});
