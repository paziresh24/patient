import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { BirthEditPanel, EditPersonPanel, SearchInsurancePanel } from './searchPerson';
import { emit, getStore } from './visitPricePreview';

const mockMutate = jest.fn();
let mockSubs: any[] = [];
const mockUserInfo: any = {
  id: 'u-self',
  name: 'محمد مهدی',
  family: 'سلیمیان',
  national_code: '4421719481',
  cell: '9912429235',
  gender: 'male',
};

jest.mock('next-translate/useTranslation', () => () => ({
  t: (k: string) => k,
}));

jest.mock('@/modules/login/store/userInfo', () => ({
  useUserInfoStore: (sel: any) =>
    sel({
      isLogin: true,
      info: mockUserInfo,
      setUserInfo: jest.fn(),
    }),
}));

jest.mock('@/common/apis/services/auth/subuser/getSubuser', () => ({
  useGetSubuser: () => ({
    data: { data: { result: mockSubs } },
    mutate: mockMutate,
    isIdle: false,
    isLoading: false,
  }),
}));

jest.mock('@/common/apis/services/auth/subuser/addSubuser', () => ({
  useAddSubuser: () => ({ mutateAsync: jest.fn(), isLoading: false }),
}));

jest.mock('@/common/apis/services/auth/subuser/editSubuser', () => ({
  useEditSubuser: () => ({ mutateAsync: jest.fn(), isLoading: false }),
}));

jest.mock('@/common/apis/services/auth/user/patchUser', () => ({
  usePatchUser: () => ({ mutateAsync: jest.fn(), isLoading: false }),
}));

let mockInquiryResult: any = { base: 'none', supp: 'none' };
jest.mock('@/modules/visitFeeV2/realPrice', () => ({
  ...jest.requireActual('@/modules/visitFeeV2/realPrice'),
  getRealInquiry: () => mockInquiryResult,
  retryInquiry: jest.fn(),
}));

describe('SearchInsurancePanel (Booking-aligned design)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    emit({ ins: {} });
    mockInquiryResult = { base: 'none', supp: 'none' };
    mockSubs = [
      // duplicate sub_user with the same national code as the account holder — must be deduplicated
      { id: 'dup-1', name: 'محمد مهدی', family: 'سلیمیان', national_code: '4421719481', cell: '09912429235', created_at: '2026-02-01' },
      { id: 'sub-child', name: 'سارا', family: 'سلیمیان', national_code: '0011111127', cell: '09121112233', gender: 'female', created_at: '2026-01-01' },
    ];
  });

  it('deduplicates self from sub_users, resets dangling forWhom, and renders zero raw input boxes inside cards', () => {
    emit({ ins: {}, forWhom: 'dup-1', forName: 'محمد مهدی سلیمیان' });
    const onEditBirth = jest.fn();
    const { container } = render(
      <SearchInsurancePanel onDone={jest.fn()} onAdd={jest.fn()} onEdit={jest.fn()} onEditPerson={jest.fn()} onEditBirth={onEditBirth} />,
    );

    expect(screen.getByTestId('search-for-self')).toBeTruthy();
    expect(screen.queryByTestId('search-for-dup-1')).toBeNull();
    expect(screen.getByTestId('search-for-sub-child')).toBeTruthy();
    expect(getStore().forWhom).toBeUndefined();

    // No raw <input> inside the person picker cards, even when birth date is missing on an uninsured user
    expect(container.querySelectorAll('[data-testid="search-for-picker"] input').length).toBe(0);

    // Instead, a quiet «ثبت تاریخ تولد» action is offered on the selected card and opens the dedicated subpage
    const addBirthBtn = screen.getByTestId('person-birth-add');
    expect(addBirthBtn.textContent).toBe('ثبت تاریخ تولد');
    fireEvent.click(addBirthBtn);
    expect(onEditBirth).toHaveBeenCalledTimes(1);
  });

  it('pre-fills uppercase defaultValues in EditPersonPanel for the clicked family member', () => {
    const onEditPerson = jest.fn();
    render(<SearchInsurancePanel onDone={jest.fn()} onAdd={jest.fn()} onEdit={jest.fn()} onEditPerson={onEditPerson} onEditBirth={jest.fn()} />);

    const childCard = screen.getByTestId('search-for-sub-child');
    const editBtn = childCard.querySelector('[aria-label="ویرایش"]') as HTMLButtonElement;
    fireEvent.click(editBtn);
    expect(onEditPerson).toHaveBeenCalledTimes(1);

    const { container } = render(<EditPersonPanel onDone={jest.fn()} />);
    const nameInput = container.querySelector('input[name="name"]') as HTMLInputElement;
    const familyInput = container.querySelector('input[name="family"]') as HTMLInputElement;
    expect(nameInput.value).toBe('سارا');
    expect(familyInput.value).toBe('سلیمیان');
  });

  it('shows birth date and age automatically when returned by the insurance inquiry', () => {
    mockInquiryResult = { base: 'tamin', supp: 'dana', birth: '2018-06-02' };
    render(<SearchInsurancePanel onDone={jest.fn()} onAdd={jest.fn()} onEdit={jest.fn()} onEditPerson={jest.fn()} onEditBirth={jest.fn()} />);

    expect(screen.queryByTestId('person-birth-add')).toBeNull();
    const birthNode = screen.getByTestId('person-birth');
    expect(birthNode.textContent).toContain('۱۳۹۷/۰۳/۱۲');
    expect(birthNode.textContent).toContain('ساله');
  });

  it('formats Persian birth date cleanly in BirthEditPanel and saves valid dates only', () => {
    const onDone = jest.fn();
    const { unmount } = render(
      <SearchInsurancePanel onDone={jest.fn()} onAdd={jest.fn()} onEdit={jest.fn()} onEditPerson={jest.fn()} onEditBirth={jest.fn()} />,
    );
    fireEvent.click(screen.getByTestId('person-birth-add'));
    unmount();
    render(<BirthEditPanel onDone={onDone} />);

    const input = screen.getByPlaceholderText('مثال: ۱۳۷۲/۱۲/۰۳') as HTMLInputElement;
    const saveBtn = screen.getByTestId('person-birth-save') as HTMLButtonElement;
    expect(saveBtn.disabled).toBe(true);

    // Invalid month 14 keeps save disabled
    fireEvent.change(input, { target: { value: '13721403' } });
    expect(saveBtn.disabled).toBe(true);

    // Key-by-key numeric keypad typing (without slashes): 1 -> 13 -> 137 -> 1372 -> 1372/1 -> 1372/12 -> 1372/12/0 -> 1372/12/03
    fireEvent.change(input, { target: { value: '' } });
    for (const digit of ['1', '3', '7', '2', '1', '2', '0', '3']) {
      fireEvent.change(input, { target: { value: `${input.value}${digit}` } });
    }
    expect(input.value).toBe('۱۳۷۲/۱۲/۰۳');
    expect(saveBtn.disabled).toBe(false);

    // Backspace across auto-inserted slashes does not get stuck
    fireEvent.change(input, { target: { value: '۱۳۷۲/۱۲/۰' } });
    fireEvent.change(input, { target: { value: '۱۳۷۲/۱۲/' } });
    expect(input.value).toBe('۱۳۷۲/۱۲');

    // Explicit 1-digit month/day with slashes (`1372/3/5`) also stays valid
    fireEvent.change(input, { target: { value: '1372/3/5' } });
    expect(input.value).toBe('۱۳۷۲/۳/۵');
    expect(saveBtn.disabled).toBe(false);

    // Put back 1372/12/03 and submit
    fireEvent.change(input, { target: { value: '13721203' } });
    expect(input.value).toBe('۱۳۷۲/۱۲/۰۳');
    expect(saveBtn.disabled).toBe(false);

    fireEvent.submit(input.closest('form')!);
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(JSON.parse(window.localStorage.getItem('search_person_birth') || '{}').self).toBe('1994-02-22');
    expect(getStore().ins).toBeDefined();
  });
});
