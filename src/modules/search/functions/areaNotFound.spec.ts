import { areaNotFoundFor, __clearAreaNotFoundCache } from './areaNotFound';

// DR-43 review (2026-10-31): every 404 on a three-segment /s/ path used to fire one more backend search (does the parent
// specialty page exist?). Bots make many such 404s. The extra lookup runs only for a real area route, and once per
// city + specialty per pod.
beforeEach(() => __clearAreaNotFoundCache());

describe('areaNotFoundFor', () => {
  it('a known specialty in the city → the area dead-end page', async () => {
    const lookup = jest.fn(async () => true);
    expect(await areaNotFoundFor(['tehran', 'dermatology', 'evin'], lookup)).toEqual({ city: 'tehran', gexp: 'dermatology' });
    expect(lookup).toHaveBeenCalledWith('tehran', 'dermatology');
  });

  it('no extra lookup for a path that is not an area route (exp-/q-, odd slugs, other lengths)', async () => {
    const lookup = jest.fn(async () => true);
    for (const params of [['tehran', 'exp-obstetrics-gynecology', 'saadat-abad'], ['tehran', 'q-foo', 'x'], ['tehran', 'a b', 'x'], ['tehran', 'dermatology'], undefined])
      expect(await areaNotFoundFor(params, lookup)).toBeNull();
    expect(lookup).not.toHaveBeenCalled();
  });

  it('one lookup per city + specialty, whatever the area slug, including a «no» answer', async () => {
    const yes = jest.fn(async () => true);
    await areaNotFoundFor(['tehran', 'dermatology', 'a'], yes);
    await areaNotFoundFor(['tehran', 'dermatology', 'b'], yes);
    expect(yes).toHaveBeenCalledTimes(1);
    const no = jest.fn(async () => false);
    expect(await areaNotFoundFor(['tehran', 'wp-admin', 'a'], no)).toBeNull();
    expect(await areaNotFoundFor(['tehran', 'wp-admin', 'b'], no)).toBeNull();
    expect(no).toHaveBeenCalledTimes(1);
  });

  it('a failed lookup is the default 404', async () => {
    expect(await areaNotFoundFor(['tehran', 'dermatology', 'a'], () => Promise.reject(new Error('down')))).toBeNull();
  });
});
