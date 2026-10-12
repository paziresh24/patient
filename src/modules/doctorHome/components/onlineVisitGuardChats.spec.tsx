import { render, screen } from '@testing-library/react';
import { OnlineVisitGuardChats, formatOverdueLabel } from './onlineVisitGuardChats';
import type { OnlineVisitGuardChat } from '../apis/onlineVisit';

const chats = (rows: Partial<OnlineVisitGuardChat>[]): OnlineVisitGuardChat[] =>
  rows.map((row, index) => ({ ticket_id: index + 1, ...row }) as OnlineVisitGuardChat);

describe('formatOverdueLabel — ساعتِ معوقِ خوانا', () => {
  it('زیر یک شبانه‌روز «ساعت» می‌گوید حتی وقتی گرد می‌شود به ۲۴', () => {
    expect(formatOverdueLabel(3)).toContain('ساعت');
    expect(formatOverdueLabel(23.6)).toContain('ساعت');
    expect(formatOverdueLabel(23.6)).not.toContain('روز');
  });

  it('از ۲۴ ساعت به بعد «روز» می‌گوید (حداقل ۱، بدون اعشار — گردکردن روی نیم‌روز)', () => {
    expect(formatOverdueLabel(24)).toContain('روز');
    expect(formatOverdueLabel(35)).toContain('روز');
    expect(formatOverdueLabel(48)).toContain('روز');
  });

  it('مقدار تهی/صفر به یک ساعت جمع نمی‌شود به روز', () => {
    expect(formatOverdueLabel(null)).toContain('ساعت');
    expect(formatOverdueLabel(0)).toContain('ساعت');
  });
});

describe('OnlineVisitGuardChats — جدول چت‌های بی‌پاسخ', () => {
  const onChatClick = jest.fn();

  it('هر ردیف یک لینک کامل به چت است و بیمار بی‌نام «بدون نام» می‌شود', () => {
    render(
      <OnlineVisitGuardChats
        openCount={2}
        chats={chats([
          { patient_name: 'سحر حسینیان', hours_overdue: 7.7, chat_url: 'https://hami.paziresh24.com/tickets/11' },
          { patient_name: null, hours_overdue: 30, chat_url: 'https://hami.paziresh24.com/tickets/12' },
        ])}
        onChatClick={onChatClick}
      />,
    );

    const first = screen.getByRole('link', { name: /رفتن به چت — سحر حسینیان/ });
    expect(first).toHaveAttribute('href', 'https://hami.paziresh24.com/tickets/11');
    expect(first).toHaveAttribute('target', '_blank');

    expect(screen.getByRole('link', { name: /رفتن به چت — بدون نام/ })).toHaveAttribute(
      'href',
      'https://hami.paziresh24.com/tickets/12',
    );
  });

  it('چیپ معوقی: زیر آستانهٔ ۲ ساعت ملایم، بالای آن هشدار — مقایسه روی مقدار خام', () => {
    const { container } = render(
      <OnlineVisitGuardChats
        openCount={2}
        chats={chats([
          { patient_name: 'الف', hours_overdue: 1.4, chat_url: 'https://x/1' },
          { patient_name: 'ب', hours_overdue: 2.4, chat_url: 'https://x/2' },
        ])}
        onChatClick={onChatClick}
      />,
    );

    const chips = container.querySelectorAll('[data-overdue-chip]');
    expect(chips).toHaveLength(2);
    expect(chips[0]).toHaveAttribute('data-overdue-chip', 'fresh');
    expect(chips[1]).toHaveAttribute('data-overdue-chip', 'overdue');
    expect(chips[0]).toHaveTextContent('ساعت');
    expect(chips[1]).toHaveTextContent('ساعت');
  });

  it('متن lead برای تک‌چت و چند چت جدا است (شمارندهٔ رسمی بک‌اند، نه طول آرایه)', () => {
    const single = render(
      <OnlineVisitGuardChats openCount={1} chats={chats([{ patient_name: 'الف', chat_url: 'https://x/1' }])} onChatClick={onChatClick} />,
    );
    expect(single.getByText(/این چت بیش از ۲ ساعت بی‌پاسخ/)).toBeInTheDocument();

    const many = render(
      <OnlineVisitGuardChats
        openCount={3}
        chats={chats([
          { patient_name: 'الف', chat_url: 'https://x/1' },
          { patient_name: 'ب', chat_url: 'https://x/2' },
        ])}
        onChatClick={onChatClick}
      />,
    );
    expect(many.getByText(/این چت‌ها بیش از ۲ ساعت بی‌پاسخ/)).toBeInTheDocument();
  });
});
