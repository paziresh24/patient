jest.mock('next/config', () => () => ({ publicRuntimeConfig: {}, serverRuntimeConfig: {} }));
import { fitToSize, tileGrid } from './widgetPreview';
import { WidgetBlock } from '../types';

const t = (text: string, extra: Partial<WidgetBlock> = {}): WidgetBlock => ({ type: 'text', text, ...extra });
const texts = (b?: WidgetBlock): string[] => (b ? (b.type === 'text' ? [b.text ?? ''] : (b.children ?? []).flatMap(texts)) : []);

describe('widget preview: the tree for the real size, as the app (HomeWidget.fit)', () => {
  const tree: WidgetBlock = {
    type: 'column',
    children: [t('wide row', { hideBelowWidth: 200 }), t('compact row', { hideAboveWidth: 199 }), t('second line', { hideBelowHeight: 100 })],
  };

  it('a 2×2 (176 wide) keeps the compact variant and drops the wide one', () => {
    expect(texts(fitToSize(tree, 176, 184))).toEqual(['compact row', 'second line']);
  });

  it('a 4×1 (368 wide, 96 tall) keeps the wide variant and drops the second line', () => {
    expect(texts(fitToSize(tree, 368, 96))).toEqual(['wide row']);
  });
});

describe('widget preview: a row of tiles, as the app (CustomLayout.wrapped)', () => {
  const tiles: WidgetBlock = {
    type: 'row', itemWidth: 72, itemHeight: 67, rowGap: 25, wrap: 2, maxColumns: 4,
    children: ['a', 'b', 'c', 'd', 'e', 'f'].map(x => t(x)),
  };
  const ids = (lines: WidgetBlock[][]) => lines.map(l => l.map(b => b.text).join(''));

  it('a 4×1 (352×80 inside) shows one row of four, never squeezed', () => {
    expect(ids(tileGrid(tiles, 352, 80).lines)).toEqual(['abcd']);
  });

  it('a 2×2 (160×168 inside) shows two rows of two', () => {
    expect(ids(tileGrid(tiles, 160, 168).lines)).toEqual(['ab', 'cd']);
  });
});
