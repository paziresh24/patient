jest.mock('next/config', () => () => ({ publicRuntimeConfig: {}, serverRuntimeConfig: {} }));
import { oneSectionPerRole } from './useWidgetGallery';
import { WidgetKindItem } from './types';

const kind = (id: string, section: string, order: number, title = section): WidgetKindItem =>
  ({ id, title: id, preview: { v: 1, views: {} }, settings: [], section: { id: section, title }, order }) as WidgetKindItem;

describe('widget page: one section per role, nothing shared', () => {
  it('a doctor: the shared kinds join «ویجت‌های پزشک», most used on top', () => {
    const out = oneSectionPerRole([
      kind('main', 'doctor', 1, 'ویجت‌های پزشک'),
      kind('online', 'doctor', 2, 'ویجت‌های پزشک'),
      kind('actions', 'general', 10, 'عمومی'),
      kind('chats', 'general', 11, 'عمومی'),
      kind('search', 'general', 12, 'عمومی'),
    ]);
    expect(out.map(k => [k.id, k.section.title])).toEqual([
      ['main', 'ویجت‌های پزشک'],
      ['online', 'ویجت‌های پزشک'],
      ['actions', 'ویجت‌های پزشک'],
      ['chats', 'ویجت‌های پزشک'],
      ['search', 'ویجت‌های پزشک'],
    ]);
  });

  it('a patient: search joins «ویجت‌های بیمار» after the patient widget', () => {
    const out = oneSectionPerRole([kind('search', 'general', 50, 'عمومی'), kind('main', 'patient', 1, 'ویجت‌های بیمار')]);
    expect(out.map(k => [k.id, k.section.id])).toEqual([
      ['main', 'patient'],
      ['search', 'patient'],
    ]);
  });

  it('no role section at all: left as the server sent it', () => {
    expect(oneSectionPerRole([kind('main', 'general', 0)]).map(k => k.section.id)).toEqual(['general']);
  });
});
