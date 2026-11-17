import { supportTicketUrl, toSupportItems } from './supportInbox';

describe('toSupportItems', () => {
  it('makes one row per request from its notifications, showing the newest message', () => {
    const items = toSupportItems([
      { id: 1, ticket_id: 10, message: 'اول', is_read: false, created_at: '2026-09-25T09:00:00Z' },
      { id: 2, ticket_id: 10, message: 'دوم', is_read: false, created_at: '2026-09-25T10:00:00Z' },
      { id: 3, ticket_id: 11, message: 'درخواست دیگر', is_read: true, created_at: '2026-09-25T08:00:00Z' },
    ]);
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({ body: 'دوم', url: supportTicketUrl(10), read: false, category: 'support' });
    expect(items[0].title).toContain('پشتیبانی');
    expect(items[1]).toMatchObject({ body: 'درخواست دیگر', read: true, title: 'پشتیبانی' });
  });

  it('keeps a notification without a request as its own, with no link', () => {
    const items = toSupportItems([{ id: 5, message: 'اطلاعیه', is_read: false, created_at: '2026-09-25T10:00:00Z' }]);
    expect(items).toHaveLength(1);
    expect(items[0].url).toBeNull();
  });
});
