import { act, fireEvent, render, screen } from '@testing-library/react';
import ResultFeedback, { claritySession } from './resultFeedback';

const sendFeedback = jest.fn(async (_ticketId: string, score: number, _extra?: unknown) => score);
jest.mock('@/common/apis/services/booking/openingQueue', () => ({
  sendOpeningQueueFeedback: (ticketId: string, score: number, extra?: unknown) => sendFeedback(ticketId, score, extra),
}));

describe('ResultFeedback on the receipt (only the ticket id is known there)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    sendFeedback.mockClear();
  });

  it('asks once; after an answer this browser is not asked again for that ticket', async () => {
    const first = render(<ResultFeedback ticket={{ ticket_id: 't-r' }} />);
    expect(screen.getByText('این روش نوبت‌دهی چطور بود؟')).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'خوب' }));
    });
    expect(sendFeedback).toHaveBeenCalledWith('t-r', 3, {});
    expect(screen.getByText('نظر شما ثبت شد.')).toBeTruthy();
    first.unmount();
    render(<ResultFeedback ticket={{ ticket_id: 't-r' }} />);
    expect(screen.queryByText('این روش نوبت‌دهی چطور بود؟')).toBeNull();
    expect(screen.getByText('نظر شما ثبت شد.')).toBeTruthy();
  });

  it('«بد» first asks what was wrong, then sends the words with the Clarity recording of the visit', async () => {
    document.cookie = '_clck=abc123%7C2%7Cfr5%7C0%7C1; path=/';
    document.cookie = '_clsk=s9x8y7%7C1732860000000%7C3%7C1%7Cq.clarity.ms%2Fcollect; path=/';
    const clarity = jest.fn();
    (window as unknown as { clarity: jest.Mock }).clarity = clarity;
    render(<ResultFeedback ticket={{ ticket_id: 't-bad' }} />);
    fireEvent.click(screen.getByRole('button', { name: 'بد' }));
    expect(sendFeedback).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('چه چیزی خوب نبود؟ (اختیاری)'), { target: { value: '  صفحه گیر کرد  ' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'ثبت نظر' }));
    });
    expect(sendFeedback).toHaveBeenCalledWith('t-bad', 1, { text: 'صفحه گیر کرد', session: { user: 'abc123', session: 's9x8y7' } });
    expect(clarity).toHaveBeenCalledWith('upgrade', 'opening-queue-bad-feedback');
    expect(screen.getByText('نظر شما ثبت شد.')).toBeTruthy();
  });

  it('no Clarity cookies: no recording, nothing made up', () => {
    expect(claritySession('')).toBeNull();
    expect(claritySession('_clck=../evil|1; _clsk=ok1234|2')).toBeNull();
  });
});
