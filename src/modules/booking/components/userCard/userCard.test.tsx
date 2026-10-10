import { fireEvent, render, waitFor } from '@testing-library/react';

import { UserCard } from './userCard';

const editSubuserMutate = jest.fn();
const patchUserMutate = jest.fn();

jest.mock('@/common/apis/services/auth/subuser/editSubuser', () => ({
  useEditSubuser: () => ({ mutateAsync: editSubuserMutate, reset: jest.fn(), isLoading: false, data: undefined }),
}));
jest.mock('@/common/apis/services/auth/user/patchUser', () => ({
  usePatchUser: () => ({ mutateAsync: patchUserMutate, reset: jest.fn(), isLoading: false, data: undefined }),
}));
jest.mock('@/common/components/atom/modal', () => ({
  __esModule: true,
  default: ({ isOpen, children }: { isOpen: boolean; children: React.ReactNode }) => (isOpen ? <div>{children}</div> : null),
}));
jest.mock('next/config', () => () => ({ publicRuntimeConfig: {}, serverRuntimeConfig: {} }));
jest.mock('@growthbook/growthbook-react', () => ({
  ...jest.requireActual('@growthbook/growthbook-react'),
  useFeatureValue: (_: string, fallback: unknown) => fallback,
}));
jest.mock('@/common/growthbook/client', () => ({
  growthbook: { setAttributes: jest.fn(), getAttributes: () => ({}), refreshFeatures: jest.fn() },
}));
jest.mock('next-translate/useTranslation', () => () => ({ t: (key: string) => key }));

const baseProps = {
  userId: '42',
  name: 'گندم',
  family: 'قانع',
  nationalCode: '4423590999',
  gender: 'female',
  isForeigner: false,
  select: false,
  onSelect: jest.fn(),
  shouldShowMessengers: false,
  editable: true,
};

const openEditForm = (container: HTMLElement, getByText: (text: string) => HTMLElement) => {
  fireEvent.click(getByText('ویرایش'));
  return container.querySelector('form') as HTMLFormElement;
};

beforeAll(() => {
  window.matchMedia = jest.fn().mockReturnValue({ matches: false, addEventListener: jest.fn(), removeEventListener: jest.fn() });
});

beforeEach(() => {
  editSubuserMutate.mockReset().mockResolvedValue({ data: { status: 1 } });
  patchUserMutate.mockReset().mockResolvedValue({});
});

describe('UserCard edit form', () => {
  it('shows the family member’s current mobile number in the edit form', () => {
    const { container, getByText } = render(<UserCard {...baseProps} type="subUser" cell="09130972070" />);
    const form = openEditForm(container, getByText);
    expect(form.querySelector<HTMLInputElement>('input[name="cell"]')?.value).toBe('09130972070');
  });

  it('saves a family member without retyping the mobile number, keeping it unchanged', async () => {
    const { container, getByText } = render(<UserCard {...baseProps} type="subUser" cell="09130972070" />);
    fireEvent.submit(openEditForm(container, getByText));
    await waitFor(() => expect(editSubuserMutate).toHaveBeenCalledTimes(1));
    expect(editSubuserMutate.mock.calls[0][0]).toMatchObject({ id: '42', cell: '09130972070', gender: 'female' });
  });

  it('leaves the field empty (and still opens) for a family member without a number', () => {
    const { container, getByText } = render(<UserCard {...baseProps} type="subUser" />);
    const form = openEditForm(container, getByText);
    expect(form.querySelector<HTMLInputElement>('input[name="cell"]')?.value).toBe('');
  });

  it('never sends the account owner’s own number when they edit themselves', async () => {
    const { container, getByText } = render(<UserCard {...baseProps} type="user" cell="09131589703" />);
    const form = openEditForm(container, getByText);
    expect(form.querySelector('input[name="cell"]')).toBeNull();
    fireEvent.submit(form);
    await waitFor(() => expect(patchUserMutate).toHaveBeenCalledTimes(1));
    expect(patchUserMutate.mock.calls[0][0]).not.toHaveProperty('cell');
  });
});
