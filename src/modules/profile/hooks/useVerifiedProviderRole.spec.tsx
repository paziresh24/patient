import React from 'react';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import axios from 'axios';

let killed = false;
jest.mock('@growthbook/growthbook-react', () => ({ useFeatureIsOn: () => killed }));
jest.mock('axios');
jest.mock('@/common/apis/services/doctor/getDoctorMedicalCode', () => ({ getDoctorMedicalCode: jest.fn() }));

import { useVerifiedProviderRole } from './useVerifiedProviderRole';
import { getDoctorMedicalCode } from '@/common/apis/services/doctor/getDoctorMedicalCode';

const nurse = { role: 'nurse' as const, fieldKey: 'nursing' as const, fieldLabel: 'پرستاری' };
const wrapper = ({ children }: { children: React.ReactNode }) => (
  <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
);
const get = axios.get as jest.Mock;

describe('useVerifiedProviderRole (rollout)', () => {
  beforeEach(() => {
    killed = false;
    get.mockReset();
    (getDoctorMedicalCode as jest.Mock).mockReset();
  });

  it('profile: the server answer is used from the first render, no browser request', () => {
    const { result } = renderHook(
      () => useVerifiedProviderRole({ rollout: true, initial: { resolved: true, role: nurse }, medicalCode: '286070', firstName: 'م', lastName: 'ا' }),
      { wrapper },
    );
    expect(result.current.role).toEqual(nurse);
    expect(get).not.toHaveBeenCalled();
  });

  it('profile: server says «not a nurse» → no badge, no browser request', () => {
    const { result } = renderHook(
      () => useVerifiedProviderRole({ rollout: true, initial: { resolved: true, role: null }, medicalCode: '233401', firstName: 'س', lastName: 'ا' }),
      { wrapper },
    );
    expect(result.current.role).toBeNull();
    expect(get).not.toHaveBeenCalled();
  });

  it('kill switch on → hidden even with a server answer', () => {
    killed = true;
    const { result } = renderHook(() => useVerifiedProviderRole({ rollout: true, initial: { resolved: true, role: nurse } }), { wrapper });
    expect(result.current.role).toBeNull();
  });

  it('profile: server did not know (timeout) → the browser asks Mohr, as before', async () => {
    get.mockResolvedValue({ data: { data: { verified: true, role: 'nurse', field_key: 'nursing', field_label: 'پرستاری' } } });
    const { result } = renderHook(
      () => useVerifiedProviderRole({ rollout: true, initial: { resolved: false, role: null }, medicalCode: '286070', firstName: 'م', lastName: 'ا' }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.role).toEqual(nurse));
    expect(get.mock.calls[0][0]).toContain('mohr.paziresh24.com');
  });

  it('booking: one call to our own server, never drprofile + Mohr from the browser', async () => {
    get.mockResolvedValue({ data: { resolved: true, role: nurse } });
    const { result } = renderHook(
      () => useVerifiedProviderRole({ rollout: true, viaServer: true, slug: 'دکتر-x', firstName: 'م', lastName: 'ا' }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.role).toEqual(nurse));
    expect(get).toHaveBeenCalledTimes(1);
    expect(get.mock.calls[0][0]).toBe('/api/provider-role');
    expect(getDoctorMedicalCode).not.toHaveBeenCalled();
  });

  it('booking: server unknown → no badge', async () => {
    get.mockResolvedValue({ data: { resolved: false, role: null } });
    const { result } = renderHook(
      () => useVerifiedProviderRole({ rollout: true, viaServer: true, slug: 'دکتر-x', firstName: 'م', lastName: 'ا' }),
      { wrapper },
    );
    await waitFor(() => expect(get).toHaveBeenCalled());
    expect(result.current.role).toBeNull();
  });
});
