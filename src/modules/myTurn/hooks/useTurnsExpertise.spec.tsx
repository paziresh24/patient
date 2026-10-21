import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { ReactNode } from 'react';
import { drProfileClient } from '@/common/apis/client';
import { useTurnsExpertise } from './useTurnsExpertise';

jest.mock('@/common/apis/client', () => ({ drProfileClient: { get: jest.fn() } }));
jest.mock('@/common/services/splunk', () => ({ splunkInstance: () => ({ sendEvent: jest.fn() }) }));

const mockedGet = drProfileClient.get as jest.Mock;

const expertise = (alias: string, degree = 'متخصص', name = 'قلب') => ({
  id: alias,
  alias_title: alias,
  graduation_date: null,
  expertise: { id: 1, name, slug: 'x' },
  degree: { id: 1, name: degree },
  groups: [],
});

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
);

describe('useTurnsExpertise', () => {
  afterEach(() => mockedGet.mockReset());

  it('fetches each distinct doctor once from drprofile and shows its first expertise', async () => {
    mockedGet.mockImplementation((url: string) =>
      Promise.resolve({ data: url.includes(encodeURIComponent('دکتر-الف')) ? [expertise('متخصص قلب')] : [expertise('', 'فوق تخصص', 'گوارش')] }),
    );
    const books = [{ doctor_info: { slug: 'دکتر-الف' } }, { doctor_info: { slug: 'دکتر-الف' } }, { doctor_info: { slug: 'دکتر-ب' } }];

    const { result } = renderHook(() => useTurnsExpertise(books), { wrapper });

    expect(result.current(books[0].doctor_info)).toBe('');
    await waitFor(() => expect(result.current(books[0].doctor_info)).toBe('متخصص قلب'));
    await waitFor(() => expect(result.current(books[2].doctor_info)).toBe('فوق تخصص گوارش'));
    expect(mockedGet).toHaveBeenCalledTimes(2);
    expect(mockedGet).toHaveBeenCalledWith(`/api/doctors/${encodeURIComponent('دکتر-الف')}/expertise`, expect.anything());
  });

  it('keeps expertise the API already sent and does not call drprofile for it', () => {
    const books = [
      { doctor_info: { slug: 'a', display_expertise: 'نمایشی' } },
      { doctor_info: { slug: 'b', expertises: [expertise('از API')] } },
    ];
    const { result } = renderHook(() => useTurnsExpertise(books), { wrapper });

    expect(result.current(books[0].doctor_info)).toBe('نمایشی');
    expect(result.current(books[1].doctor_info)).toBe('از API');
    expect(mockedGet).not.toHaveBeenCalled();
  });

  it('shows nothing when drprofile fails or the doctor has no slug', async () => {
    mockedGet.mockRejectedValue(new Error('network down'));
    const books = [{ doctor_info: { slug: 'c' } }, { doctor_info: {} }];
    const { result } = renderHook(() => useTurnsExpertise(books), { wrapper });

    await waitFor(() => expect(mockedGet).toHaveBeenCalledTimes(1));
    expect(result.current(books[0].doctor_info)).toBe('');
    expect(result.current(books[1].doctor_info)).toBe('');
  });
});
