import { useFeatureIsOn } from '@growthbook/growthbook-react';

export const LOGIN_KEYBOARD_FIX_FLAG = 'login-sheet-keyboard-fix';

/**
 * Mobile login sheet: let vaul lift the sheet above the on-screen keyboard (repositionInputs) so the code boxes and the
 * submit button are not hidden behind it. Off by default; rolled out through GrowthBook (first only the owner's terminals).
 * `variant` is added to every `legacy-login-steps` Splunk event so control and fix can be compared.
 */
export const useLoginKeyboardFix = () => {
  const enabled = useFeatureIsOn(LOGIN_KEYBOARD_FIX_FLAG);
  return { enabled, variant: enabled ? 'kb_fix' : 'control' } as const;
};
