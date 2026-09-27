/**
 * The one hook that answers "may Yara run, here, now?" — for the page itself and
 * for the one place that offers it.
 *
 * ### Two switches, both required
 *
 * 1. **`publicRuntimeConfig.CHAT_MVP_ENABLED`** — the master switch, read from the
 *    process env at *server start*. Never a `NEXT_PUBLIC_*` value: the Dockerfile
 *    builds with no build args, so those inline as `undefined` and the feature
 *    would deploy permanently dark.
 * 2. **GrowthBook `yara_symptom_invite`** — the seconds-level kill-switch for the
 *    offer shown under symptom searches. The page does not need it: someone who
 *    typed `/yara` or followed a link has already chosen.
 *
 * ### Where Yara is offered, and why only there (owner 2026-09-27)
 *
 * The homepage invite is gone. In 30 days 11,667 devices saw it, 258 clicked, 253
 * of those were logged out and hit a login wall, and most conversations that did
 * happen were people who had just searched a doctor's name and came back to ask
 * Yara the same thing — a dead end in both places. The one kind of question Yara
 * answers better is a patient describing a symptom, and that is exactly where
 * plain search does worst: 34% of symptom searchers click a result against 70%
 * for everything else (ghane ops-log 2026-09-27). So the offer lives under
 * symptom searches only; see `yaraSymptomInvite.tsx`.
 *
 * The host allow-list (never on a university/partner site) and the partner check
 * apply to both surfaces: they are safety rules, not rollout knobs.
 */
import { useMemo } from 'react';
import getConfig from 'next/config';
import { useFeatureIsOn } from '@growthbook/growthbook-react';
import useCustomize from '@/common/hooks/useCustomize';
import { chatIneligibleReason, type ChatIneligibleReason } from './chatEligibility';
export { chatRouteAllowed } from './chatEligibility';

/** Lazy + defensive: `getConfig()` returns undefined outside a Next runtime (tests). */
const runtimeConfig = (): Record<string, unknown> =>
  (getConfig()?.publicRuntimeConfig ?? {}) as Record<string, unknown>;

/** GrowthBook kill-switch for the symptom-search offer (the A/B split itself is in `symptomInvite.ts`). */
export const SYMPTOM_INVITE_FLAG = 'yara_symptom_invite';

export type ChatSurface = 'page' | 'symptom_invite';

export interface ChatGate {
  allowed: boolean;
  /** null when allowed; otherwise the first gate that said no. */
  reason: ChatIneligibleReason | null;
}

export function useChatGate(surface: ChatSurface = 'page'): ChatGate {
  const partnerKey = useCustomize(state => state.customize?.partnerKey);
  const inviteOn = useFeatureIsOn(SYMPTOM_INVITE_FLAG);
  const masterOn = String(runtimeConfig().CHAT_MVP_ENABLED ?? '') === 'true';

  return useMemo(() => {
    const reason = chatIneligibleReason({
      // `window` is absent during SSR. "No host yet" must mean "not eligible
      // yet", never "eligible" — Yara is a client-only enhancement.
      host: typeof window === 'undefined' ? '' : window.location.host,
      partnerKey,
      featureEnabled: masterOn && (surface === 'page' || inviteOn),
    });
    return { allowed: reason === null, reason };
  }, [partnerKey, masterOn, inviteOn, surface]);
}
