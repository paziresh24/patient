import { registerAndroidDevice } from '@/common/apis/services/notifications/inbox';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  NATIVE_PUSH_RESULT_EVENT,
  isNativePushCapable,
  isNativePushEnabled,
  markNativePushEnabled,
  nativePushEnableUrl,
  rememberNativePushCapability,
  takeNativePushResult,
} from '../utils/nativePush';

export type NativePushOutcome = 'granted' | 'denied';

/**
 * The app's notification permission flow without any UI: each place that asks (doctor home,
 * patient after booking, …) draws its own banner and result sheet with its own copy.
 */
export const useNativePushPrompt = ({ onEvent }: { onEvent?: (name: string, data?: Record<string, unknown>) => void } = {}) => {
  const [canAsk, setCanAsk] = useState(false);
  const [outcome, setOutcome] = useState<NativePushOutcome | null>(null);
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;

  useEffect(() => {
    rememberNativePushCapability();
    const handle = () => {
      const result = takeNativePushResult();
      if (!result) return;
      onEventRef.current?.('push_enable_result', { granted: result.granted, token: !!result.token });
      if (!result.granted) {
        setOutcome('denied');
        // Link the phone even so: it can be turned on later in settings.
        if (result.token) registerAndroidDevice(result.token).catch(() => undefined);
        return;
      }
      if (!result.token) {
        setOutcome('denied');
        return;
      }
      registerAndroidDevice(result.token)
        .then(() => {
          markNativePushEnabled();
          setCanAsk(false);
          setOutcome('granted');
        })
        .catch(() => setOutcome('denied'));
    };
    handle();
    setCanAsk(isNativePushCapable() && !isNativePushEnabled());
    // New apps answer live over the TWA message channel (no reload); see NATIVE_PUSH_INLINE_SCRIPT.
    window.addEventListener(NATIVE_PUSH_RESULT_EVENT, handle);
    return () => window.removeEventListener(NATIVE_PUSH_RESULT_EVENT, handle);
  }, []);

  const enable = useCallback(() => {
    onEventRef.current?.('push_enable_click');
    window.location.href = nativePushEnableUrl(window.location.pathname + window.location.search);
  }, []);

  const dismissOutcome = useCallback(() => setOutcome(null), []);

  return { canAsk, outcome, enable, dismissOutcome };
};
