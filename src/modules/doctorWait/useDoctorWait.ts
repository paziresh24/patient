import {
  addDoctorWait,
  cancelDoctorWait,
  doctorWaitsQueryKey,
  listDoctorWaits,
} from '@/common/apis/services/notifications/doctorWaits';
import { useNativePushPrompt } from '@/modules/doctorHome/hooks/useNativePushPrompt';
import { useLoginModalContext } from '@/modules/login/context/loginModal';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { sendDoctorProfileEvent } from '@/modules/profile/events/nightBatEvents';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect } from 'react';
import { toast } from 'react-hot-toast';
import { useDoctorWaitSheet } from './pending';

export const sendWaitEvent = (type: string, data: Record<string, unknown> = {}) =>
  sendDoctorProfileEvent('doctor_wait', type, data);

/**
 * Waiting for one doctor, inside the app: signs in if needed, starts the wait on the notifications
 * service, then asks Android for notifications when they are not on yet.
 */
export const useDoctorWait = (slug: string, doctorName: string, { enabled = true }: { enabled?: boolean } = {}) => {
  const queryClient = useQueryClient();
  const [isLogin, loginPending] = useUserInfoStore(state => [state.isLogin, state.pending]);
  const { handleOpenLoginModal } = useLoginModalContext();
  const prompt = useNativePushPrompt({ onEvent: (name, data) => sendWaitEvent(name, { slug, ...data }) });

  const waits = useQuery(doctorWaitsQueryKey, listDoctorWaits, { enabled: enabled && isLogin, staleTime: 60_000 });
  const isWaiting = !!waits.data?.some(wait => wait.slug === slug);

  const add = useMutation(() => addDoctorWait(slug, doctorName), {
    onSuccess: () => queryClient.invalidateQueries(doctorWaitsQueryKey),
  });
  const cancel = useMutation(() => cancelDoctorWait(slug), {
    onSuccess: () => queryClient.invalidateQueries(doctorWaitsQueryKey),
  });

  // Turning the wait on shows its own state on screen (the sheet's done view, the profile row), so no
  // success toast; only a refused notification permission needs a word.
  useEffect(() => {
    if (prompt.outcome === 'denied') toast('بدون اجازهٔ اعلان، خبرش به شما نمی‌رسد. از تنظیمات گوشی روشنش کنید.');
    if (prompt.outcome) prompt.dismissOutcome();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prompt.outcome]);

  const subscribe = useCallback(async () => {
    try {
      await add.mutateAsync();
      sendWaitEvent('subscribed', { slug, ask_permission: prompt.canAsk });
      if (prompt.canAsk) prompt.enable();
      return true;
    } catch {
      toast.error('ثبت نشد؛ دوباره امتحان کنید.');
      return false;
    }
  }, [add, prompt, slug]);

  /**
   * Resolves true once the wait is on (after sign-in when needed), false when it failed or the
   * patient closed the sign-in. `onLogin(true)` fires while the sign-in sheet is up, so a sheet that
   * started it can step aside instead of showing two sheets on top of each other.
   */
  const start = useCallback(
    ({ onLogin }: { onLogin?: (open: boolean) => void } = {}) =>
      new Promise<boolean>(resolve => {
        if (isLogin) return void subscribe().then(resolve);
        sendWaitEvent('login_needed', { slug });
        const signIn = (open: boolean) => {
          useDoctorWaitSheet.getState().setOpen(open); // keeps the substitute doctor's popup off the sign-in
          onLogin?.(open);
        };
        signIn(true);
        handleOpenLoginModal({
          state: true,
          postLogin: () =>
            void subscribe().then(ok => {
              signIn(false);
              resolve(ok);
            }),
          onClose: () => {
            signIn(false);
            resolve(false);
          },
        });
      }),
    [handleOpenLoginModal, isLogin, slug, subscribe],
  );

  const stop = useCallback(async () => {
    try {
      await cancel.mutateAsync();
      sendWaitEvent('cancelled', { slug });
    } catch {
      toast.error('لغو نشد؛ دوباره امتحان کنید.');
    }
  }, [cancel, slug]);

  return { isWaiting, isLoading: loginPending || waits.isInitialLoading, busy: add.isLoading || cancel.isLoading, start, stop };
};
