import { renderHook } from '@testing-library/react';
import { useFactorActionGuard } from './useFactorActionGuard';

it('invalidates pending work after disabling, including when the invoice becomes available again', async () => {
  const hook = renderHook(({ disabled }) => useFactorActionGuard(disabled, 'doctor/service'), { initialProps: { disabled: false } });
  const canProceed = hook.result.current();
  let resolve!: () => void;
  const pending = new Promise<void>(done => { resolve = done; });
  const reserve = jest.fn();
  const action = pending.then(() => { if (canProceed()) reserve(); });
  hook.rerender({ disabled: true });
  hook.rerender({ disabled: false });
  resolve();
  await action;
  expect(reserve).not.toHaveBeenCalled();
  expect(hook.result.current()()).toBe(true);
});

it('invalidates deferred login callbacks on a new invoice or unmount', () => {
  const hook = renderHook(({ identity }) => useFactorActionGuard(false, identity), { initialProps: { identity: 'a' } });
  const canLoginProceed = hook.result.current();
  hook.rerender({ identity: 'b' });
  expect(canLoginProceed()).toBe(false);
  const canPaymentProceed = hook.result.current();
  hook.unmount();
  expect(canPaymentProceed()).toBe(false);
});
