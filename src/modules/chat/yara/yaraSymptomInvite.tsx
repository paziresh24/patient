/**
 * «بگویید چه حسی دارید» — the offer under a symptom search (owner 2026-09-27).
 *
 * Shown only when all of these hold:
 *  - the search text reads as a symptom (`isSymptomQuery`);
 *  - the page/host gates and the `yara_symptom_invite` kill-switch allow it;
 *  - the device has a `terminal_id` and hashed into the `invite` arm;
 *  - the patient has not clicked anything in the results for `INVITE_DELAY_MS`
 *    (someone who found a doctor does not need Yara, and must not be nagged).
 *
 * The control arm goes through exactly the same steps and logs the same
 * `eligible` event at the same moment, then shows nothing. That symmetry is what
 * makes "bookings per eligible device, invite vs control" a fair comparison.
 *
 * A fixed bar, not a card in the list: inserting a block into the results after
 * a delay would shift the page under the patient's thumb.
 */
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { getCookie } from 'cookies-next';
import { useKeepAliveActive } from '@/common/hooks/useKeepAliveShown';
import { sendSymptomInviteEvent } from '../chatApi';
import { useChatGate } from '../useChatGate';
import {
  CLICKED_EVENT,
  clickedKey,
  dismissedKey,
  eligibleKey,
  isSymptomQuery,
  session,
  symptomInviteArm,
} from './symptomInvite';
export { markSearchResultClick } from './symptomInvite';

/** Long enough to click the first result if it is the right one; short enough to still be on the page. */
export const INVITE_DELAY_MS = 6000;

export const YaraSymptomInvite = ({ text }: { text: string }) => {
  const gate = useChatGate('symptom_invite');
  const [visible, setVisible] = useState(false);
  const clicked = useRef(false);
  const q = String(text ?? '').trim();
  const eligibleQuery = gate.allowed && isSymptomQuery(q);
  // The search page is kept alive (docs/performance.md §۳.۵): leaving it no longer unmounts
  // this component. `active` makes the effect stop on leave and start again on Back, exactly
  // like the unmount/remount it used to get — so events never fire on the next page.
  const active = useKeepAliveActive();

  useEffect(() => {
    setVisible(false);
    if (!active || !eligibleQuery) return undefined;
    const arm = symptomInviteArm(getCookie('terminal_id'));
    if (!arm) return undefined;
    clicked.current = session()?.getItem(clickedKey(q)) === '1';
    if (clicked.current) return undefined;

    const onClick = (e: Event) => {
      if ((e as CustomEvent).detail === q) {
        clicked.current = true;
        setVisible(false);
      }
    };
    window.addEventListener(CLICKED_EVENT, onClick);
    const timer = setTimeout(() => {
      if (clicked.current) return;
      const store = session();
      if (store?.getItem(eligibleKey(q)) !== '1') {
        try {
          store?.setItem(eligibleKey(q), '1');
        } catch {
          /* counted once per mount instead — acceptable */
        }
        sendSymptomInviteEvent('eligible', arm, q);
      }
      // `view` on every showing (not deduped like `eligible`), so view→click is
      // honest; a bar the patient closed stays closed for this search.
      if (arm === 'invite' && store?.getItem(dismissedKey(q)) !== '1') {
        sendSymptomInviteEvent('view', arm, q);
        setVisible(true);
      }
    }, INVITE_DELAY_MS);
    return () => {
      clearTimeout(timer);
      window.removeEventListener(CLICKED_EVENT, onClick);
    };
  }, [active, eligibleQuery, q]);

  if (!visible) return null;

  return (
    <div
      dir="rtl"
      data-testid="yara-symptom-invite"
      className="fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-30 mx-auto flex max-w-lg items-center gap-3 rounded-2xl border border-solid border-[#d6e0ff] bg-white p-3 shadow-lg md:bottom-6"
    >
      <p className="min-w-0 flex-1 text-xs leading-6 text-[#344054]">
        نمی‌دانید کدام پزشک؟ <span className="font-bold text-[#101828]">بگویید چه حسی دارید</span> تا کمک کنیم پزشک مناسب را
        پیدا کنید.
      </p>
      <Link
        href={`/yara?q=${encodeURIComponent(q)}&from=symptom_search`}
        prefetch={false}
        className="shrink-0 rounded-xl bg-primary px-3 py-2 text-xs font-bold text-white"
        onClick={() => sendSymptomInviteEvent('click', 'invite', q)}
      >
        گفت‌وگو با یارا
      </Link>
      <button
        type="button"
        aria-label="بستن"
        className="shrink-0 px-1 text-lg leading-none text-[#98a2b3]"
        onClick={() => {
          setVisible(false);
          try {
            session()?.setItem(dismissedKey(q), '1');
          } catch {
            /* closed for this mount only */
          }
          sendSymptomInviteEvent('dismiss', 'invite', q);
        }}
      >
        ×
      </button>
    </div>
  );
};

export default YaraSymptomInvite;
