/**
 * The gate in front of `/yara`, from the patient's side.
 *
 * No login wall any more (owner 2026-09-27): a guest gets the conversation itself —
 * khesht answers anonymous turns and archives nothing. What must still never
 * happen is Yara on a university/partner host, or a 404.
 */
jest.mock('@/common/apis/services/booking/getBooks', () => ({ getBooks: jest.fn().mockResolvedValue({ data: [] }) }));
jest.mock('@/common/apis/services/booking/removeBook', () => ({ removeBook: jest.fn() }));
// کارتِ /s در ماژول‌اسکوپ getConfig می‌خواند — بیرونِ Next باید mock باشد.
jest.mock('next/config', () => () => ({ publicRuntimeConfig: {}, serverRuntimeConfig: {} }));
jest.mock('cookies-next', () => ({ getCookie: jest.fn().mockReturnValue('terminal-1') }));
jest.mock('next/router', () => ({ useRouter: () => ({ asPath: '/yara', query: {}, isReady: true, push: jest.fn(), replace: jest.fn() }) }));
// storeِ واقعی زنجیره‌اش به getConfig می‌رسد؛ mockِ selector-خور (zustand-style).
jest.mock('@/modules/login/store/userInfo', () => ({
  useUserInfoStore: (selector: (s: unknown) => unknown) => selector({ info: {}, isLogin: false, pending: false }),
}));
jest.mock('../chatApi', () => ({
  postTurn: jest.fn(),
  getConversation: jest.fn(),
  listConversations: jest.fn().mockResolvedValue([]),
  sendChatView: jest.fn(),
  sendChatClick: jest.fn(),
  sendChatExit: jest.fn(),
  sendYaraEvent: jest.fn(),
}));
jest.mock('../useChatGate', () => ({ useChatGate: jest.fn() }));

import { render, screen } from '@testing-library/react';
import { postTurn } from '../chatApi';
import { useChatGate } from '../useChatGate';
import YaraPage from './yaraPage';

const mockGate = useChatGate as jest.MockedFunction<typeof useChatGate>;

const gate = (reason: ReturnType<typeof useChatGate>['reason']) =>
  mockGate.mockReturnValue({ allowed: reason === null, reason });

beforeEach(() => jest.clearAllMocks());

describe('مهمان (لاگین‌نکرده)', () => {
  it('خودِ گفت‌وگو را می‌بیند، نه دیوارِ ورود', () => {
    gate(null);
    render(<YaraPage />);
    expect(screen.getByLabelText('پیام شما به یارا')).toBeInTheDocument();
    expect(screen.queryByTestId('yara-login-cta')).not.toBeInTheDocument();
  });
});

describe('گیتِ بسته', () => {
  it('فلگِ خاموش ⇒ صفحه‌ی مؤدبانه، نه ۴۰۴ و نه چت', () => {
    gate('feature_off');
    render(<YaraPage />);

    expect(screen.getByTestId('yara-unavailable')).toHaveTextContent('یارا هنوز برای حساب شما فعال نشده است.');
    expect(screen.queryByLabelText('پیام شما به یارا')).not.toBeInTheDocument();
    expect(screen.queryByTestId('yara-login-cta')).not.toBeInTheDocument();
  });

  it('هاستِ غیرمجاز (دانشگاه) ⇒ همان صفحه‌ی بسته، حتی اگر کاربر لاگین باشد', () => {
    gate('host_not_allowed');
    render(<YaraPage />);
    expect(screen.getByTestId('yara-unavailable')).toBeInTheDocument();
    expect(postTurn).not.toHaveBeenCalled();
  });
});

describe('گیتِ باز', () => {
  it('کاربرِ مجاز خودِ گفت‌وگو را می‌بیند', () => {
    gate(null);
    render(<YaraPage />);
    expect(screen.getByLabelText('پیام شما به یارا')).toBeInTheDocument();
  });
});
