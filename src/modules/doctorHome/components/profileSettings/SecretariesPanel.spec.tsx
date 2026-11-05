import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import SecretariesPanel from './SecretariesPanel';

const mockList = jest.fn();
const mockInvite = jest.fn();
const mockRevoke = jest.fn();
const mockUpdate = jest.fn();
const mockToastSuccess = jest.fn();
const mockToastError = jest.fn();

jest.mock('next/config', () => () => ({ publicRuntimeConfig: {} }));
jest.mock('react-hot-toast', () => ({ toast: { success: (m: string) => mockToastSuccess(m), error: (m: string) => mockToastError(m) } }));
jest.mock('@/modules/doctorPanel/secretary/api', () => ({
  ...jest.requireActual('@/modules/doctorPanel/secretary/api'),
  getSecretaries: () => mockList(),
  inviteSecretary: (input: unknown) => mockInvite(input),
  revokeSecretary: (id: string) => mockRevoke(id),
  updateSecretary: (id: string, centers: unknown) => mockUpdate(id, centers),
  getSecretaryActivity: () => Promise.resolve([]),
}));
jest.mock('@/modules/login/store/userInfo', () => ({
  useUserInfoStore: (select: (state: unknown) => unknown) => select({ info: { provider: { centers: [{ id: '10', name: 'مطب شهرک' }] } } }),
}));
// the top-bar «دعوت» action is rendered by the settings host; show it inline here
jest.mock('@/common/components/settings/settingsList', () => ({
  ...jest.requireActual('@/common/components/settings/settingsList'),
  SettingsDone: ({ label, disabled, onClick }: { label: string; disabled?: boolean; onClick: () => void }) => (
    <button disabled={disabled} onClick={onClick}>
      {label}
    </button>
  ),
}));

const renderPanel = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <SecretariesPanel onClose={jest.fn()} />
    </QueryClientProvider>,
  );

const item = (overrides = {}) => ({ id: 'a1', secretary_cell: '9120000001', status: 'invited', scopes: ['appointments', 'vacation'], created_at: '2026-10-29T10:00:00Z', accepted_at: null, ...overrides });

beforeEach(() => {
  jest.clearAllMocks();
  mockList.mockResolvedValue([]);
});

describe('SecretariesPanel', () => {
  it('keeps «دعوت» off until the number is a valid mobile, then invites with the chosen scopes in national format', async () => {
    mockInvite.mockResolvedValue(item());
    renderPanel();
    const invite = screen.getByRole('button', { name: 'دعوت' });
    expect(invite).toBeDisabled();

    fireEvent.change(screen.getByPlaceholderText('شمارهٔ موبایل منشی (۰۹…)'), { target: { value: '0912 000 0001' } });
    expect(invite).toBeEnabled();
    fireEvent.click(screen.getByText('ساعت کاری')); // turn one scope off in the only center
    fireEvent.click(invite);

    await waitFor(() => expect(mockInvite).toHaveBeenCalledWith({ cell: '9120000001', centers: [{ id: '10', scopes: ['appointments', 'vacation'] }] }));
    await waitFor(() => expect(mockToastSuccess).toHaveBeenCalled());
  });

  it('rejects a bad number and cannot invite with every scope off', () => {
    renderPanel();
    fireEvent.change(screen.getByPlaceholderText('شمارهٔ موبایل منشی (۰۹…)'), { target: { value: '0212345678' } });
    expect(screen.getByRole('button', { name: 'دعوت' })).toBeDisabled();
    fireEvent.change(screen.getByPlaceholderText('شمارهٔ موبایل منشی (۰۹…)'), { target: { value: '09120000001' } });
    fireEvent.click(screen.getByText('دسترسی منشی به این مرکز')); // close the only center
    expect(screen.getByRole('button', { name: 'دعوت' })).toBeDisabled();
  });

  it('saves per-center changes of an existing secretary', async () => {
    mockList.mockResolvedValue([item({ center_scopes: [{ id: '10', scopes: ['appointments'] }] })]);
    mockUpdate.mockResolvedValue(item());
    renderPanel();
    fireEvent.click(await screen.findByText(/منتظر ورود منشی · ۱ مرکز: مطب شهرک/));
    fireEvent.click(screen.getAllByText('مرخصی').slice(-1)[0]);
    fireEvent.click(screen.getByText('ذخیرهٔ دسترسی‌ها'));
    await waitFor(() => expect(mockUpdate).toHaveBeenCalledWith('a1', [{ id: '10', scopes: ['appointments', 'vacation'] }]));
  });

  it('shows the server reason when the invitation is refused (five-secretary limit)', async () => {
    mockInvite.mockRejectedValue({ response: { data: { message: 'limit' } } });
    renderPanel();
    fireEvent.change(screen.getByPlaceholderText('شمارهٔ موبایل منشی (۰۹…)'), { target: { value: '09120000001' } });
    fireEvent.click(screen.getByRole('button', { name: 'دعوت' }));
    await waitFor(() => expect(mockToastError).toHaveBeenCalledWith(expect.stringContaining('حداکثر ۵ منشی')));
  });

  it('lists secretaries with their state and revokes only after choosing one', async () => {
    mockList.mockResolvedValue([item(), item({ id: 'a2', secretary_cell: '9120000002', status: 'active', scopes: ['schedule'] })]);
    mockRevoke.mockResolvedValue(undefined);
    renderPanel();

    expect(await screen.findByText(/منتظر ورود منشی · مراجعین، مرخصی/)).toBeInTheDocument();
    expect(screen.getByText(/فعال · ساعت کاری/)).toBeInTheDocument();
    expect(screen.queryByText('قطع دسترسی این منشی')).not.toBeInTheDocument();

    fireEvent.click(screen.getByText(/فعال · ساعت کاری/));
    fireEvent.click(screen.getByText('قطع دسترسی این منشی'));
    await waitFor(() => expect(mockRevoke).toHaveBeenCalledWith('a2'));
  });
});
