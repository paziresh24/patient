import haptic from '@/common/utils/haptics';
import classNames from '@/common/utils/classNames';
import { useSupportPolling } from '@/modules/hami/app/support/useSupportPolling';
import { useRouter } from 'next/router';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AssistantRequest, useDoctorAssistant } from './store';

/**
 * «دستیار» in the doctor's bottom bar (owner-approved design v4 «الف», 2026-11-22 — /workspace/work/doctor-assistant/v4.html):
 * one tap grows the bar, where it stands, into one plain white surface (no outline) over the dimmed page;
 * a single round button is the mic while the box is empty and «send» once there is something to send.
 * The agent does the request a few minutes later and the notice above the bar says so.
 * Opening it again lists the recent requests and their state; one waiting for the doctor is answered from here.
 */

const SUGGESTIONS = ['مرخصی می‌خواهم', 'ساعت کاری را عوض کن', 'نوبت‌دهی را موقت ببند'];
const SENT_NOTICE_MS = 6000;
/** Above the keyboard. Samsung's keyboard toolbar sits ~15px over what visualViewport reports (measured on an S24 FE). */
const KEYBOARD_GAP = 24;
const SURFACE_SHADOW = 'shadow-[0_10px_40px_rgb(15_23_42_/_0.18),0_1px_2px_rgb(15_23_42_/_0.06)]';
const CARD_SHADOW = 'shadow-[0_10px_30px_rgb(15_23_42_/_0.14)]';

/** What the agent is told about where the doctor asked from. */
const pageLabelOf = (pathname: string) => {
  if (pathname.startsWith('/dashboard/apps/drapp/appointments')) return 'مراجعین من';
  if (pathname === '/_' || pathname === '/_/') return 'خانهٔ پنل';
  if (pathname.startsWith('/_/profile')) return 'پروفایل';
  if (pathname.startsWith('/_/chats')) return 'گفت‌وگوها';
  return undefined;
};

/** How far the on-screen keyboard covers the bottom of the layout viewport. */
const useKeyboardInset = (enabled: boolean) => {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    if (!enabled || typeof window === 'undefined' || !window.visualViewport) return undefined;
    const vv = window.visualViewport;
    const update = () => setInset(Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)));
    update();
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    return () => {
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
      setInset(0);
    };
  }, [enabled]);
  return inset;
};

export const NavAssistantIcon = ({ isSolid, size = 24 }: { isSolid?: boolean; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
    <path
      d="M12 3.5l1.8 4.7 4.7 1.8-4.7 1.8L12 16.5l-1.8-4.7L5.5 10l4.7-1.8z"
      stroke="currentColor"
      strokeWidth={isSolid ? 2.2 : 1.5}
      strokeLinejoin="round"
      fill={isSolid ? 'currentColor' : 'none'}
    />
    <path
      d="M18.5 15.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinejoin="round"
      fill={isSolid ? 'currentColor' : 'none'}
    />
  </svg>
);

const MicIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5 11a7 7 0 0 0 14 0M12 18v3" strokeLinecap="round" />
  </svg>
);

const SendIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
    <path d="M12 19V5M5 12l7-7 7 7" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const StopIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden>
    <rect x="5" y="5" width="14" height="14" rx="3" fill="currentColor" />
  </svg>
);

const Spinner = ({ className }: { className?: string }) => (
  <span aria-hidden className={classNames('block h-4 w-4 animate-spin rounded-full border-2 motion-reduce:animate-none', className)} />
);

const STATUS: Record<AssistantRequest['status'], { label: string; dot: string; text: string }> = {
  done: { label: 'انجام شد', dot: 'bg-green-500', text: 'text-green-700' },
  needs_you: { label: 'منتظر پاسخ شما', dot: 'bg-primary', text: 'text-primary' },
  working: { label: 'در دست انجام', dot: 'bg-amber-500', text: 'text-amber-700' },
};

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`.replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[+d]);

/** Voice instead of typing: recorded on the phone, sent with the request as an attachment. */
const useVoiceRecorder = () => {
  const setVoice = useDoctorAssistant(state => state.setVoice);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const startedRef = useRef(0);

  useEffect(() => {
    if (!recording) return undefined;
    const t = window.setInterval(() => setSeconds(Math.round((Date.now() - startedRef.current) / 1000)), 500);
    return () => window.clearInterval(t);
  }, [recording]);

  useEffect(() => () => recorderRef.current?.stop(), []);

  const supported =
    typeof window !== 'undefined' && typeof window.MediaRecorder !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);

  const toggle = async () => {
    if (recording) {
      recorderRef.current?.stop();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      recorder.ondataavailable = e => e.data.size && chunks.push(e.data);
      recorder.onstop = () => {
        stream.getTracks().forEach(track => track.stop());
        setRecording(false);
        const secs = Math.round((Date.now() - startedRef.current) / 1000);
        if (chunks.length && secs >= 1) setVoice({ blob: new Blob(chunks, { type: recorder.mimeType || 'audio/webm' }), seconds: secs });
      };
      recorderRef.current = recorder;
      startedRef.current = Date.now();
      setSeconds(0);
      recorder.start();
      setRecording(true);
      haptic('impact');
    } catch {
      haptic('error');
    }
  };

  return { supported, recording, seconds, toggle };
};

const RequestsList = () => {
  const router = useRouter();
  const { requests, selectedId, select, closeBar } = useDoctorAssistant();
  const recent = requests.slice(0, 3);
  if (!recent.length) return null;
  return (
    <div
      className={classNames(
        'mb-2 rounded-[22px] bg-white py-1 text-[13px] animate-[assistant-in_200ms_cubic-bezier(0.2,0,0,1)]',
        CARD_SHADOW,
      )}
    >
      <div className="px-3.5 pb-1 pt-2 text-[11px] font-medium text-slate-400">درخواست‌های اخیر</div>
      {recent.map(r => {
        const open = r.id === selectedId;
        const status = STATUS[r.status];
        return (
          <div key={r.id}>
            <button type="button" className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-right" onClick={() => select(r.id)}>
              <i className={classNames('h-2 w-2 shrink-0 rounded-full', status.dot)} aria-hidden />
              <span className="min-w-0 flex-1 truncate text-slate-800">{r.title}</span>
              <small className={classNames('shrink-0 text-[11px]', status.text)}>{status.label}</small>
            </button>
            {open && (
              <div className="px-3.5 pb-3 text-[13px] leading-7 text-slate-700">
                {r.lastAnswer ? (
                  <p className="m-0 max-h-[30vh] overflow-y-auto whitespace-pre-line rounded-2xl bg-slate-50 px-3 py-2">{r.lastAnswer}</p>
                ) : (
                  <p className="m-0 text-slate-500">دستیار روی این درخواست کار می‌کند و وقتی تمام شد خبرتان می‌کند.</p>
                )}
                <button
                  type="button"
                  className="mt-1 text-xs font-medium text-primary"
                  onClick={() => {
                    closeBar();
                    router.push(`/_/support/chats/${r.id}`);
                  }}
                >
                  دیدن کل گفتگو
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};

/** The grown bar: recent requests (or suggestions) and the composer, over the dimmed page. */
export const DoctorAssistantLayer = () => {
  const router = useRouter();
  const { open, draft, voice, sending, error, requests, selectedId, closeBar, setDraft, setVoice, submit } = useDoctorAssistant();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const keyboard = useKeyboardInset(open);
  const mic = useVoiceRecorder();
  const replyTo = requests.find(r => r.id === selectedId && r.status === 'needs_you');

  useEffect(() => {
    if (!open) return undefined;
    inputRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeBar();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, closeBar]);

  if (!open || typeof document === 'undefined') return null;

  const hasContent = Boolean(draft.trim()) || Boolean(voice);
  const send = async () => {
    if (!hasContent || sending) return;
    const ok = await submit(pageLabelOf(router.pathname));
    haptic(ok ? 'success' : 'error');
  };

  // one button: stop while recording, send once there is something, otherwise the mic
  const action = mic.recording ? 'stop' : hasContent || !mic.supported ? 'send' : 'mic';

  return createPortal(
    <div className="fixed inset-0 z-[60] md:hidden" dir="rtl">
      <button
        type="button"
        aria-label="بستن دستیار"
        className="absolute inset-0 h-full w-full cursor-default bg-slate-900/[0.28] backdrop-blur-[2px] animate-[assistant-fade_150ms_ease-out]"
        onClick={closeBar}
      />
      <div
        className="absolute inset-x-0 flex flex-col px-[clamp(12px,calc(20vw_-_52px),24px)] pb-[calc(12px_+_env(safe-area-inset-bottom))]"
        style={keyboard ? { bottom: keyboard + KEYBOARD_GAP, paddingBottom: 0 } : { bottom: 0 }}
      >
        {requests.length ? (
          <RequestsList />
        ) : draft.trim() ? null : (
          <div className="mb-2.5 flex flex-wrap gap-1.5">
            {SUGGESTIONS.map(s => (
              <button
                key={s}
                type="button"
                className="press shrink-0 rounded-full bg-white/[0.92] px-3 py-[7px] text-xs text-slate-800 shadow-[0_1px_3px_rgb(0_0_0_/_0.08)]"
                onClick={() => {
                  haptic('selection');
                  setDraft(draft.trim() ? `${draft.trim()} ${s} ` : `${s} `);
                  inputRef.current?.focus({ preventScroll: true });
                }}
              >
                {s}
              </button>
            ))}
          </div>
        )}

        <div
          className={classNames(
            'rounded-[28px] bg-white px-3.5 pb-2.5 pt-3.5 animate-[assistant-bar_180ms_cubic-bezier(0.2,0,0,1)]',
            SURFACE_SHADOW,
          )}
        >
          {mic.recording ? (
            <div className="flex min-h-[96px] items-center gap-2.5" aria-live="polite">
              <span className="text-[13px] font-bold text-red-500">{clock(mic.seconds)}</span>
              <span
                aria-hidden
                className="h-7 flex-1 animate-pulse rounded opacity-70 motion-reduce:animate-none"
                style={{
                  background: 'repeating-linear-gradient(90deg,#3861fb 0 3px,transparent 3px 7px)',
                  WebkitMaskImage: 'linear-gradient(90deg,transparent,#000 15%,#000 85%,transparent)',
                }}
              />
            </div>
          ) : (
            <textarea
              ref={inputRef}
              value={draft}
              aria-label="درخواست شما"
              placeholder={replyTo ? 'پاسخ‌تان به دستیار…' : 'چه کاری برایتان انجام بدهم؟'}
              className="block min-h-[96px] w-full resize-none bg-transparent text-[15px] leading-[1.9] text-slate-900 outline-none placeholder:text-slate-400"
              // no focus ring: the whole surface is the field (Chrome draws its own ring otherwise)
              style={{ maxHeight: '40vh', outline: 'none', boxShadow: 'none' }}
              onChange={e => {
                setDraft(e.target.value);
                e.target.style.height = 'auto';
                e.target.style.height = `${Math.max(96, e.target.scrollHeight)}px`;
              }}
            />
          )}
          {voice && !mic.recording && (
            <div className="mb-1 inline-flex items-center gap-2 rounded-full bg-slate-100 py-1.5 pe-2 ps-3 text-xs text-slate-700">
              <MicIcon />
              پیام صوتی {clock(voice.seconds)}
              <button type="button" aria-label="حذف پیام صوتی" className="px-1 text-slate-400" onClick={() => setVoice(null)}>
                ✕
              </button>
            </div>
          )}
          {error && <p className="m-0 mb-1 text-xs text-red-600">{error}</p>}
          <div className="mt-1 flex items-center">
            <span className="flex-1" />
            {action === 'stop' && (
              <button
                type="button"
                aria-label="پایان ضبط"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-red-100 text-red-500"
                onClick={mic.toggle}
              >
                <StopIcon />
              </button>
            )}
            {action === 'mic' && (
              <button
                type="button"
                aria-label="گفتن با صدا"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-[#f2f2f2] text-slate-700"
                onClick={mic.toggle}
              >
                <MicIcon />
              </button>
            )}
            {action === 'send' && (
              <button
                type="button"
                aria-label={replyTo ? 'فرستادن پاسخ' : 'فرستادن درخواست'}
                disabled={!hasContent || sending}
                className={classNames(
                  'flex h-10 w-10 items-center justify-center rounded-full transition-colors',
                  hasContent ? 'bg-primary text-white shadow-[0_4px_12px_rgb(56_97_251_/_0.35)]' : 'bg-slate-200 text-slate-400',
                )}
                onClick={send}
              >
                {sending ? <Spinner className="border-white/40 border-t-white" /> : <SendIcon />}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
};

/** Checks the open requests now and then, so the answer reaches the doctor without them asking. */
export const useDoctorAssistantPolling = (enabled: boolean, userId?: string | number | null) => {
  const { hydrate, refreshAll, requests, open } = useDoctorAssistant();
  useEffect(() => {
    if (enabled && userId) hydrate(String(userId));
  }, [enabled, userId, hydrate]);
  const anyOpen = requests.some(r => r.status !== 'done');
  useEffect(() => {
    if (enabled && (anyOpen || open)) refreshAll();
  }, [enabled, open]); // eslint-disable-line react-hooks/exhaustive-deps
  useSupportPolling(refreshAll, 20000, enabled && anyOpen);
};

/** A request is in progress: the small orange dot on «دستیار». */
export const useDoctorAssistantBusy = () => useDoctorAssistant(state => state.requests.some(r => r.status === 'working'));

/** Above the bar: «به دستیار سپرده شد» right after filing, and the result when it comes. */
export const DoctorAssistantNotice = () => {
  const { notice, dismissNotice, openBar } = useDoctorAssistant();
  useEffect(() => {
    if (notice?.kind !== 'sent') return undefined;
    const t = window.setTimeout(dismissNotice, SENT_NOTICE_MS);
    return () => window.clearTimeout(t);
  }, [notice, dismissNotice]);
  if (!notice) return null;

  const sent = notice.kind === 'sent';
  return (
    <div
      role="status"
      className={classNames(
        'pointer-events-auto absolute inset-x-0 bottom-full mb-2 flex items-center gap-2.5 rounded-[20px] bg-white px-3.5 py-3 text-[12.5px] leading-[1.75] text-slate-600 animate-[assistant-in_200ms_cubic-bezier(0.2,0,0,1)]',
        CARD_SHADOW,
      )}
      onClick={sent ? dismissNotice : undefined}
    >
      <span
        aria-hidden
        className={classNames(
          'flex h-8 w-8 shrink-0 items-center justify-center rounded-full',
          sent ? 'bg-amber-100' : 'bg-green-100 text-green-700',
        )}
      >
        {sent ? <Spinner className="border-amber-200 border-t-amber-600" /> : '✓'}
      </span>
      <div className="min-w-0 flex-1">
        <b className="block text-[13px] text-slate-900">{sent ? 'به دستیار سپرده شد' : notice.title}</b>
        {sent ? (
          'چند دقیقهٔ دیگر انجام می‌شود و همین‌جا خبرتان می‌کنیم.'
        ) : notice.body ? (
          <span className="line-clamp-2">{notice.body}</span>
        ) : null}
      </div>
      {!sent && (
        <button
          type="button"
          className="shrink-0 whitespace-nowrap text-[13px] font-bold text-primary"
          onClick={() => openBar(notice.ticketId)}
        >
          دیدن
        </button>
      )}
    </div>
  );
};

export default DoctorAssistantLayer;

/** For specs. */
export const __test = { pageLabelOf };
