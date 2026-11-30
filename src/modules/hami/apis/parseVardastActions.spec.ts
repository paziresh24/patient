import { deriveVardastActionsFromWidgets, resolveEffectiveVardastActions } from './parseVardastActions';

describe('deriveVardastActionsFromWidgets', () => {
  it('extracts vardast::CHAT widgets with chat_button_text and deduplicates by app_key', () => {
    const widgets = [
      {
        id: '1',
        app: 'p24pr',
        placement: ['vardast::CHAT'],
        button: { chat_button_text: 'صدور نسخه' },
      },
      {
        id: '2',
        app: 'p24pr',
        placement: ['vardast::CHAT'],
        button: { chat_button_text: 'تکراری' },
      },
      {
        id: '3',
        app: 'VitaTalk',
        placement: ['booking_flow::ONLINE_VISIT_CHANNEL_BUTTON', 'vardast::CHAT'],
        button: null,
      },
      {
        id: '4',
        app: 'other',
        placement: ['services'],
        button: { chat_button_text: 'سرویس دیگر' },
      },
    ];

    expect(deriveVardastActionsFromWidgets(widgets)).toEqual([{ title: 'صدور نسخه', app_key: 'p24pr' }]);
  });
});

describe('resolveEffectiveVardastActions', () => {
  const fallback = [{ title: 'صدور نسخه', app_key: 'p24pr' }];
  const fetched = [{ title: 'صدور نسخه', app_key: 'p24pr', parameters: { appointment_id: '777' } }];

  it('returns fallback actions while server actions are empty', () => {
    expect(resolveEffectiveVardastActions([], fallback)).toBe(fallback);
  });

  it('prefers fetched actions with server parameters once available', () => {
    expect(resolveEffectiveVardastActions(fetched, fallback)).toBe(fetched);
  });
});
