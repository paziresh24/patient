jest.mock('next/config', () => () => ({ publicRuntimeConfig: {}, serverRuntimeConfig: {} }));
import { galleryLayout, groupBySection } from './widgetCatalog';
import { WidgetKindItem } from '../types';

const kind = (id: string, section: string, title = section): WidgetKindItem =>
  ({ id, title: id, preview: { v: 1, views: {} }, settings: [], section: { id: section, title }, order: 0 }) as WidgetKindItem;

describe('widget catalog: the server decides the sections and their order', () => {
  it('groups in the order the server sent, one group per section', () => {
    const groups = groupBySection([kind('main', 'doctor'), kind('chats', 'general'), kind('search', 'general'), kind('patient', 'patient')]);
    expect(groups.map(g => [g.id, g.kinds.map(k => k.id)])).toEqual([
      ['doctor', ['main']],
      ['general', ['chats', 'search']],
      ['patient', ['patient']],
    ]);
  });

  it('a patient gets no doctor section when the server sends none', () => {
    expect(groupBySection([kind('main', 'patient'), kind('chats', 'general')]).map(g => g.id)).toEqual(['patient', 'general']);
  });
});

describe('widget gallery: each kind at the size it is shown, like the iOS gallery', () => {
  const k = (id: string, sizes?: WidgetKindItem['sizes']) => ({ ...kind(id, 'doctor'), sizes }) as WidgetKindItem;

  it('the first two kinds that come as a square sit side by side, the rest full width', () => {
    const layout = galleryLayout([k('main'), k('chats', ['small', 'medium', 'square']), k('online'), k('search', ['medium'])]);
    expect(layout.map(x => [x.kind.id, x.size])).toEqual([
      ['main', 'square'],
      ['chats', 'square'],
      ['online', 'medium'],
      ['search', 'medium'],
    ]);
  });

  it('a lone square goes full width (no hole beside it)', () => {
    expect(galleryLayout([k('main', ['medium']), k('chats', ['square', 'medium'])]).map(x => x.size)).toEqual(['medium', 'medium']);
  });

  it('a kind with no 4×1 is shown at its own first size', () => {
    expect(galleryLayout([k('a', ['wide'])])[0].size).toBe('wide');
  });
});
