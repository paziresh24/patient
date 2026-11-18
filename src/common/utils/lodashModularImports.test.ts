/**
 * docs/performance.md §۳.۲۳ — `lodash` was removed from `experimental.optimizePackageImports` so that
 * `import { x } from 'lodash'` compiles to `lodash/x` (modularizeImports) instead of a barrel re-export of
 * the whole lodash.js. These tests pin the config and prove the per-method modules behave exactly like the
 * full build for every named lodash import that exists in src/ and .plasmic/ (uniq, random, reverse,
 * isEqual, template + templateSettings).
 */
/* eslint-disable @typescript-eslint/no-var-requires */
const fullLodash = require('lodash/lodash.js');

export {};

describe('lodash modular imports', () => {
  it('next.config keeps lodash out of optimizePackageImports and modularizes it per member', () => {
    const config = require('../../../next.config.js');
    expect(config.experimental.optimizePackageImports).not.toContain('lodash');
    expect(config.modularizeImports.lodash).toEqual({ transform: 'lodash/{{member}}' });
  });

  it('uniq / reverse / isEqual match the full build', () => {
    const uniq = require('lodash/uniq');
    const reverse = require('lodash/reverse');
    const isEqual = require('lodash/isEqual');
    const samples = [[1, 2, 2, 3, 1], ['a', 'b', 'a'], [], [NaN, NaN, 0, -0], [{ a: 1 }, { a: 1 }]];
    for (const s of samples) {
      expect(uniq(s)).toEqual(fullLodash.uniq(s));
      expect(reverse([...s])).toEqual(fullLodash.reverse([...s]));
    }
    const pairs: [unknown, unknown][] = [
      [['1', '2', '3'], ['1', '2', '3']],
      [['1', '2'], ['1', '3']],
      [{ a: [1, { b: 2 }] }, { a: [1, { b: 2 }] }],
      [{ a: 1 }, { a: '1' }],
      [undefined, null],
    ];
    for (const [a, b] of pairs) expect(isEqual(a, b)).toBe(fullLodash.isEqual(a, b));
  });

  it('random gives the same value for the same Math.random sequence', () => {
    // Both builds capture Math.random when the module is evaluated, so stub it before (re)loading them.
    let next = 0;
    const spy = jest.spyOn(Math, 'random').mockImplementation(() => next);
    try {
      jest.isolateModules(() => {
        const random = require('lodash/random');
        const full = require('lodash/lodash.js');
        for (const r of [0, 0.1234, 0.5, 0.999999]) {
          for (const args of [[0, 10], [5], [1.5, 2.5], [10, 0], [0, 1, true]]) {
            next = r;
            expect(random(...args)).toBe(full.random(...args));
          }
        }
      });
    } finally {
      spy.mockRestore();
    }
  });

  it('template honours the {{ }} interpolate override set via templateSettings (booking skip_call_booking)', () => {
    const template = require('lodash/template');
    const templateSettings = require('lodash/templateSettings');
    // Same statement as src/modules/booking/views/index.tsx, applied to both builds.
    templateSettings.interpolate = /{{([\s\S]+?)}}/g;
    fullLodash.templateSettings.interpolate = /{{([\s\S]+?)}}/g;
    const destination = 'https://x.test/?c={{center_id}}&s={{service_id}}&r={{request_code}}&n={{selected_name}}';
    const data = { center_id: '12', service_id: 's-1', request_code: 'AB', selected_name: 'علی' };
    expect(template(destination)(data)).toBe(fullLodash.template(destination)(data));
    expect(template(destination)(data)).toBe('https://x.test/?c=12&s=s-1&r=AB&n=علی');
  });
});
