/**
 * The offer under symptom searches — the only place Yara is offered (owner
 * 2026-09-27). Both arms must log the same `eligible` event at the same moment,
 * or the booking comparison between them is meaningless.
 */
const mockSend = jest.fn();
jest.mock('../chatApi', () => ({ sendSymptomInviteEvent: (...a: unknown[]) => mockSend(...a) }));
let mockGateAllowed = true;
jest.mock('../useChatGate', () => ({ useChatGate: () => ({ allowed: mockGateAllowed, reason: null }) }));
let mockTerminal = 'terminal-A';
jest.mock('cookies-next', () => ({ getCookie: () => mockTerminal }));
let mockArm: 'invite' | 'control' | null = 'invite';
jest.mock('./symptomInvite', () => ({
  ...jest.requireActual('./symptomInvite'),
  symptomInviteArm: () => mockArm,
}));

import { act, fireEvent, render, screen } from '@testing-library/react';
import YaraSymptomInvite, { INVITE_DELAY_MS, markSearchResultClick } from './yaraSymptomInvite';

beforeEach(() => {
  jest.useFakeTimers();
  mockSend.mockClear();
  mockGateAllowed = true;
  mockTerminal = 'terminal-A';
  mockArm = 'invite';
  window.sessionStorage.clear();
});
afterEach(() => jest.useRealTimers());

const wait = () => act(() => void jest.advanceTimersByTime(INVITE_DELAY_MS + 10));

describe('گروهِ دعوت', () => {
  it('بعد از مکث و بدونِ کلیک ظاهر می‌شود، و eligible + view ثبت می‌شود', () => {
    render(<YaraSymptomInvite text="معده درد" />);
    expect(screen.queryByTestId('yara-symptom-invite')).not.toBeInTheDocument();
    wait();
    const bar = screen.getByTestId('yara-symptom-invite');
    expect(bar).toHaveTextContent('بگویید چه حسی دارید');
    const link = screen.getByRole('link', { name: /گفت‌وگو با یارا/ });
    expect(link.getAttribute('href')).toBe(`/yara?q=${encodeURIComponent('معده درد')}&from=symptom_search`);
    expect(mockSend).toHaveBeenCalledWith('eligible', 'invite', 'معده درد');
    expect(mockSend).toHaveBeenCalledWith('view', 'invite', 'معده درد');
  });

  it('کلیک روی دعوت ثبت می‌شود', () => {
    render(<YaraSymptomInvite text="معده درد" />);
    wait();
    fireEvent.click(screen.getByRole('link', { name: /گفت‌وگو با یارا/ }));
    expect(mockSend).toHaveBeenCalledWith('click', 'invite', 'معده درد');
  });

  it('اگر کاربر روی نتیجه کلیک کرد، دعوت و eligible هیچ‌کدام نمی‌آیند', () => {
    render(<YaraSymptomInvite text="معده درد" />);
    act(() => markSearchResultClick('معده درد'));
    wait();
    expect(screen.queryByTestId('yara-symptom-invite')).not.toBeInTheDocument();
    expect(mockSend).not.toHaveBeenCalled();
  });

  it('برگشت از پروفایل (همان جستجو، کلیک‌شده) ⇒ دعوت نمی‌آید', () => {
    markSearchResultClick('معده درد');
    render(<YaraSymptomInvite text="معده درد" />);
    wait();
    expect(screen.queryByTestId('yara-symptom-invite')).not.toBeInTheDocument();
  });

  it('بستن ⇒ پنهان و ثبت', () => {
    render(<YaraSymptomInvite text="معده درد" />);
    wait();
    fireEvent.click(screen.getByRole('button', { name: 'بستن' }));
    expect(screen.queryByTestId('yara-symptom-invite')).not.toBeInTheDocument();
    expect(mockSend).toHaveBeenCalledWith('dismiss', 'invite', 'معده درد');
  });

  it('نمایشِ دوباره در همان نشست ⇒ view دوباره، eligible نه', () => {
    const { unmount } = render(<YaraSymptomInvite text="معده درد" />);
    wait();
    unmount();
    render(<YaraSymptomInvite text="معده درد" />);
    wait();
    expect(screen.getByTestId('yara-symptom-invite')).toBeInTheDocument();
    expect(mockSend.mock.calls.filter(c => c[0] === 'view')).toHaveLength(2);
    expect(mockSend.mock.calls.filter(c => c[0] === 'eligible')).toHaveLength(1);
  });

  it('بسته‌شده برای همین جستجو بسته می‌ماند', () => {
    const { unmount } = render(<YaraSymptomInvite text="معده درد" />);
    wait();
    fireEvent.click(screen.getByRole('button', { name: 'بستن' }));
    unmount();
    render(<YaraSymptomInvite text="معده درد" />);
    wait();
    expect(screen.queryByTestId('yara-symptom-invite')).not.toBeInTheDocument();
  });

  it('eligible برای یک جستجو فقط یک‌بار در این نشست', () => {
    const { unmount } = render(<YaraSymptomInvite text="معده درد" />);
    wait();
    unmount();
    render(<YaraSymptomInvite text="معده درد" />);
    wait();
    expect(mockSend.mock.calls.filter(c => c[0] === 'eligible')).toHaveLength(1);
  });
});

describe('گروهِ کنترل', () => {
  it('هیچ چیزی نمی‌بیند ولی eligible در همان لحظه ثبت می‌شود', () => {
    mockArm = 'control';
    render(<YaraSymptomInvite text="معده درد" />);
    wait();
    expect(screen.queryByTestId('yara-symptom-invite')).not.toBeInTheDocument();
    expect(mockSend).toHaveBeenCalledWith('eligible', 'control', 'معده درد');
    expect(mockSend).not.toHaveBeenCalledWith('view', expect.anything(), expect.anything());
  });
});

describe('بیرونِ آزمایش', () => {
  it('جستجوی غیرِ علامتی ⇒ هیچ', () => {
    render(<YaraSymptomInvite text="دکتر سینا رحمانی" />);
    wait();
    expect(screen.queryByTestId('yara-symptom-invite')).not.toBeInTheDocument();
    expect(mockSend).not.toHaveBeenCalled();
  });

  it('کلیدِ GrowthBook خاموش یا سایتِ دانشگاه ⇒ هیچ، حتی eligible', () => {
    mockGateAllowed = false;
    render(<YaraSymptomInvite text="معده درد" />);
    wait();
    expect(screen.queryByTestId('yara-symptom-invite')).not.toBeInTheDocument();
    expect(mockSend).not.toHaveBeenCalled();
  });

  it('دستگاهِ بی‌شناسه ⇒ هیچ', () => {
    mockArm = null;
    render(<YaraSymptomInvite text="معده درد" />);
    wait();
    expect(mockSend).not.toHaveBeenCalled();
  });
});
