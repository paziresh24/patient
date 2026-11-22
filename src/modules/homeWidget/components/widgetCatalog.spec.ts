jest.mock('next/config', () => () => ({ publicRuntimeConfig: {}, serverRuntimeConfig: {} }));
import { groupBySection } from './widgetCatalog';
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
