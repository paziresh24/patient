import { act, fireEvent, render, screen } from '@testing-library/react';
import ResultFeedback from './resultFeedback';

const sendFeedback = jest.fn(async (_ticketId: string, score: number) => score);
jest.mock('@/common/apis/services/booking/openingQueue', () => ({
  sendOpeningQueueFeedback: (ticketId: string, score: number) => sendFeedback(ticketId, score),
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
    expect(sendFeedback).toHaveBeenCalledWith('t-r', 3);
    expect(screen.getByText('نظر شما ثبت شد.')).toBeTruthy();
    first.unmount();
    render(<ResultFeedback ticket={{ ticket_id: 't-r' }} />);
    expect(screen.queryByText('این روش نوبت‌دهی چطور بود؟')).toBeNull();
    expect(screen.getByText('نظر شما ثبت شد.')).toBeTruthy();
  });
});
