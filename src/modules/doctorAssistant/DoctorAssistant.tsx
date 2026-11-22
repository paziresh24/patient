import useSheetHistory from '@/common/hooks/useSheetHistory';
import haptic from '@/common/utils/haptics';
import classNames from '@/common/utils/classNames';
import { useSupportPolling } from '@/modules/hami/app/support/useSupportPolling';
import { useRouter } from 'next/router';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useDoctorAssistant } from './store';

/**
 * «دستیار» in the doctor's bottom bar (owner-approved design v4 «الف», 2026-11-22 — /workspace/work/doctor-assistant/v4.html):
 * one tap grows the bar, where it stands, into one plain white surface (no outline) over the dimmed page;
 * a single round button is the mic while the box is empty and «send» once there is something to send.
 * The agent does the request a few minutes later and the notice above the bar says so.
 * The first time it opens on the empty composer; after that straight into the conversation, which the doctor
 * just continues (owner, 2026-11-22).
 */

const SUGGESTIONS = ['مرخصی می‌خواهم', 'ساعت کاری را عوض کن', 'نوبت‌دهی را موقت ببند'];
/** Above the keyboard. Samsung's keyboard toolbar sits ~15px over what visualViewport reports (measured on an S24 FE). */
const KEYBOARD_GAP = 24;
const SURFACE_SHADOW = 'shadow-[0_10px_40px_rgb(15_23_42_/_0.18),0_1px_2px_rgb(15_23_42_/_0.06)]';
const CARD_SHADOW = 'shadow-[0_10px_30px_rgb(15_23_42_/_0.14)]';
const BUBBLE_SHADOW = 'shadow-[0_1px_3px_rgb(15_23_42_/_0.10)]';
/** How long closing plays before the layer leaves (backdrop fades, the surface sinks back into the bar). */
const EXIT_MS = 200;
const EASE = 'cubic-bezier(0.2,0,0,1)';
/** Room the composer and the page top keep, so the conversation never runs under either. */
const CONVERSATION_RESERVED = 230;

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

/** How the panel steps back while «دستیار» is open (owner, 2026-11-22, option «الف»: «پنل عقب می‌رود»). */
const RECEDE_SCALE = 0.92;
const RECEDE_RADIUS = 28;
const RECEDE_MS = 280;
const RECEDE_SURROUND = '#0b1220';
/** A close still animating back: reopening right away finishes it first, so it cannot undo the new open. */
let pendingRestore: { timer: number; run: () => void } | null = null;

/**
 * The panel behind the assistant shrinks into a rounded card over a dark surround, as if put aside: the assistant
 * now stands in for it. Only the visible part of the page is clipped and scaled (around the middle of the screen),
 * so a scrolled page does not jump. The assistant itself is portalled to <body>, outside what shrinks.
 */
const usePanelRecede = (open: boolean) => {
  useEffect(() => {
    if (!open || typeof document === 'undefined') return undefined;
    const root = document.getElementById('__next');
    if (!root) return undefined;
    if (pendingRestore) {
      window.clearTimeout(pendingRestore.timer);
      pendingRestore.run();
      pendingRestore = null;
    }
    const html = document.documentElement;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const top = window.scrollY;
    const bottom = Math.max(0, root.scrollHeight - top - window.innerHeight);
    const before = { root: root.getAttribute('style'), htmlBg: html.style.backgroundColor, bodyBg: document.body.style.backgroundColor };

    html.style.backgroundColor = RECEDE_SURROUND;
    document.body.style.backgroundColor = RECEDE_SURROUND;
    root.style.transformOrigin = `50% ${top + window.innerHeight / 2}px`;
    root.style.clipPath = `inset(${top}px 0 ${bottom}px 0 round ${RECEDE_RADIUS}px)`;
    root.style.transition = reduce ? 'none' : `transform ${RECEDE_MS}ms cubic-bezier(0.2,0,0,1)`;
    root.style.willChange = 'transform';
    // next frame, so the transition starts from the full-size page
    const raf = window.requestAnimationFrame(() => {
      root.style.transform = `scale(${RECEDE_SCALE})`;
    });

    return () => {
      window.cancelAnimationFrame(raf);
      root.style.transform = '';
      const restore = () => {
        if (before.root === null) root.removeAttribute('style');
        else root.setAttribute('style', before.root);
        html.style.backgroundColor = before.htmlBg;
        document.body.style.backgroundColor = before.bodyBg;
      };
      if (reduce) return restore();
      const timer = window.setTimeout(() => {
        pendingRestore = null;
        restore();
      }, RECEDE_MS);
      pendingRestore = { timer, run: restore };
      return undefined;
    };
  }, [open]);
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

/** The running conversation above the composer: the doctor's messages on the right, the assistant's on the left. */
const Conversation = ({ maxHeight, leaving }: { maxHeight: string; leaving: boolean }) => {
  const thread = useDoctorAssistant(state => state.thread);
  const working = useDoctorAssistant(state => state.requests[0]?.status === 'working');
  const scrollRef = useRef<HTMLDivElement>(null);
  const messages = thread ? [...thread.earlier, ...thread.messages] : [];
  // what was there when it opened rises in a short cascade (the last few); anything after that arrives on its own
  const initialCount = useRef(messages.length);
  const answers = messages.filter(m => !m.mine).length;
  const answersSeen = useRef(answers);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: initialCount.current === messages.length ? 'auto' : 'smooth' });
  }, [messages.length, working]);

  useEffect(() => {
    // the assistant answered while the conversation is open
    if (answers > answersSeen.current) haptic('success');
    answersSeen.current = answers;
  }, [answers]);

  return (
    <div
      ref={scrollRef}
      className={classNames(
        '-mx-1 mb-2.5 flex flex-col gap-1.5 overflow-y-auto overscroll-contain px-1 pt-2',
        leaving && 'animate-[assistant-fade-out_200ms_ease-in_both]',
      )}
      style={{ maxHeight }}
      aria-live="polite"
    >
      {messages.map((m, i) => {
        const opening = i < initialCount.current;
        const cascade = opening ? i - (initialCount.current - 4) : 0;
        return (
          <p
            // positions are stable (the conversation only grows), so a message keeps its node when the server's copy replaces ours
            key={i}
            className={classNames(
              'm-0 max-w-[85%] whitespace-pre-line break-words rounded-[20px] px-3.5 py-2 text-[14px] leading-7 motion-reduce:animate-none',
              BUBBLE_SHADOW,
              m.mine
                ? 'self-start origin-bottom-right rounded-se-md bg-primary text-white'
                : 'self-end origin-bottom-left rounded-ss-md bg-white text-slate-800',
              (!opening || cascade >= 0) && 'animate-[assistant-bubble_260ms_cubic-bezier(0.2,0,0,1)_both]',
            )}
            style={cascade > 0 ? { animationDelay: `${cascade * 45}ms` } : undefined}
          >
            {m.body}
          </p>
        );
      })}
      {working && (
        <div
          className={classNames(
            'flex max-w-[85%] origin-bottom-left items-center gap-2 self-end rounded-[20px] rounded-ss-md bg-white px-3.5 py-2.5 text-[12.5px] leading-6 text-slate-600',
            'animate-[assistant-bubble_260ms_cubic-bezier(0.2,0,0,1)_both] motion-reduce:animate-none',
            BUBBLE_SHADOW,
          )}
          style={{ animationDelay: '120ms' }}
        >
          <Spinner className="shrink-0 border-amber-200 border-t-amber-600" />
          چند دقیقهٔ دیگر انجام می‌شود و همین‌جا خبرتان می‌کنیم.
        </div>
      )}
    </div>
  );
};

/** Keeps the layer on screen for its closing animation after `open` turns false. */
const useLeaving = (open: boolean) => {
  const [leaving, setLeaving] = useState(false);
  const wasOpen = useRef(open);
  useEffect(() => {
    if (open) setLeaving(false);
    const closed = wasOpen.current && !open;
    wasOpen.current = open;
    if (!closed) return undefined;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce) return undefined;
    setLeaving(true);
    const t = window.setTimeout(() => setLeaving(false), EXIT_MS);
    return () => window.clearTimeout(t);
  }, [open]);
  return leaving;
};

/** The grown bar: the conversation (or, the first time, suggestions) and the composer, over the dimmed page. */
export const DoctorAssistantLayer = () => {
  const router = useRouter();
  const { open, draft, voice, sending, error, thread, closeBar, setDraft, setVoice, submit } = useDoctorAssistant();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const keyboard = useKeyboardInset(open);
  usePanelRecede(open);
  // Back (the phone's button or the browser's) closes the assistant, like every sheet in the app
  useSheetHistory(open, closeBar, 'assistant');
  const leaving = useLeaving(open);
  const mic = useVoiceRecorder();
  const chatting = Boolean(thread);
  const minInput = chatting ? 52 : 96;

  useEffect(() => {
    if (!open) return undefined;
    inputRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeBar();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, closeBar]);

  useEffect(() => {
    // sent: the field shrinks back to its resting size
    if (!draft && inputRef.current) inputRef.current.style.height = '';
  }, [draft]);

  if ((!open && !leaving) || typeof document === 'undefined') return null;

  const hasContent = Boolean(draft.trim()) || Boolean(voice);
  const send = async () => {
    if (!hasContent || sending) return;
    const ok = await submit(pageLabelOf(router.pathname));
    haptic(ok ? 'success' : 'error');
  };

  // one button: stop while recording, send once there is something, otherwise the mic
  const action = mic.recording ? 'stop' : hasContent || !mic.supported ? 'send' : 'mic';

  return createPortal(
    <div className={classNames('fixed inset-0 z-[60] md:hidden', leaving && 'pointer-events-none')} dir="rtl">
      <button
        type="button"
        aria-label="بستن دستیار"
        className={classNames(
          'absolute inset-0 h-full w-full cursor-default bg-slate-900/[0.28] backdrop-blur-[8px] motion-reduce:animate-none',
          leaving ? 'animate-[assistant-fade-out_200ms_ease-in_both]' : 'animate-[assistant-fade_220ms_ease-out]',
        )}
        onClick={closeBar}
      />
      <div
        className="absolute inset-x-0 flex flex-col px-[clamp(12px,calc(20vw_-_52px),24px)] pb-[calc(12px_+_env(safe-area-inset-bottom))]"
        style={keyboard ? { bottom: keyboard + KEYBOARD_GAP, paddingBottom: 0 } : { bottom: 0 }}
      >
        {chatting ? (
          <Conversation
            leaving={leaving}
            maxHeight={`calc(100vh - ${keyboard ? keyboard + KEYBOARD_GAP : 0}px - ${CONVERSATION_RESERVED}px)`}
          />
        ) : draft.trim() ? null : (
          <div className={classNames('mb-2.5 flex flex-wrap gap-1.5', leaving && 'animate-[assistant-fade-out_200ms_ease-in_both]')}>
            {SUGGESTIONS.map((s, i) => (
              <button
                key={s}
                type="button"
                className="press shrink-0 rounded-full bg-white/[0.92] px-3 py-[7px] text-xs text-slate-800 shadow-[0_1px_3px_rgb(0_0_0_/_0.08)] animate-[assistant-in_240ms_cubic-bezier(0.2,0,0,1)_both] motion-reduce:animate-none"
                style={{ animationDelay: `${60 + i * 50}ms` }}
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
            'origin-bottom rounded-[28px] bg-white px-3.5 pb-2.5 pt-3.5 motion-reduce:animate-none',
            leaving
              ? 'animate-[assistant-bar-out_200ms_cubic-bezier(0.4,0,1,1)_both]'
              : 'animate-[assistant-bar_260ms_cubic-bezier(0.2,0,0,1)]',
            SURFACE_SHADOW,
          )}
        >
          {mic.recording ? (
            <div
              className="flex items-center gap-2.5 animate-[assistant-in_180ms_cubic-bezier(0.2,0,0,1)] motion-reduce:animate-none"
              style={{ minHeight: minInput }}
              aria-live="polite"
            >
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
              aria-label={chatting ? 'پیام شما' : 'درخواست شما'}
              placeholder={chatting ? 'پیام به دستیار…' : 'چه کاری برایتان انجام بدهم؟'}
              className="block w-full resize-none bg-transparent text-[15px] leading-[1.9] text-slate-900 outline-none placeholder:text-slate-400"
              // no focus ring: the whole surface is the field (Chrome draws its own ring otherwise)
              style={{ minHeight: minInput, maxHeight: chatting ? '30vh' : '40vh', outline: 'none', boxShadow: 'none' }}
              onChange={e => {
                setDraft(e.target.value);
                e.target.style.height = 'auto';
                e.target.style.height = `${Math.max(minInput, e.target.scrollHeight)}px`;
              }}
            />
          )}
          {voice && !mic.recording && (
            <div className="mb-1 inline-flex items-center gap-2 rounded-full bg-slate-100 py-1.5 pe-2 ps-3 text-xs text-slate-700 animate-[assistant-pop_220ms_cubic-bezier(0.2,0,0,1)] motion-reduce:animate-none">
              <MicIcon />
              پیام صوتی {clock(voice.seconds)}
              <button type="button" aria-label="حذف پیام صوتی" className="px-1 text-slate-400" onClick={() => setVoice(null)}>
                ✕
              </button>
            </div>
          )}
          {error && (
            <p key={error} className="m-0 mb-1 text-xs text-red-600 animate-[assistant-shake_320ms_ease-in-out] motion-reduce:animate-none">
              {error}
            </p>
          )}
          <div className="mt-1 flex items-center">
            <span className="flex-1" />
            {action === 'stop' && (
              <button
                type="button"
                aria-label="پایان ضبط"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-red-100 text-red-500 animate-[assistant-pop_200ms_cubic-bezier(0.2,0,0,1),assistant-ring_1.4s_ease-out_200ms_infinite] motion-reduce:animate-none"
                onClick={mic.toggle}
              >
                <StopIcon />
              </button>
            )}
            {action === 'mic' && (
              <button
                type="button"
                aria-label="گفتن با صدا"
                className="press flex h-10 w-10 items-center justify-center rounded-full bg-[#f2f2f2] text-slate-700 animate-[assistant-pop_200ms_cubic-bezier(0.2,0,0,1)] motion-reduce:animate-none"
                onClick={mic.toggle}
              >
                <MicIcon />
              </button>
            )}
            {action === 'send' && (
              <button
                type="button"
                aria-label={chatting ? 'فرستادن پیام' : 'فرستادن درخواست'}
                disabled={!hasContent || sending}
                className={classNames(
                  'press flex h-10 w-10 items-center justify-center rounded-full transition-[background-color,box-shadow,transform] duration-200 active:scale-90',
                  'animate-[assistant-pop_200ms_cubic-bezier(0.2,0,0,1)] motion-reduce:animate-none',
                  hasContent ? 'bg-primary text-white shadow-[0_4px_12px_rgb(56_97_251_/_0.35)]' : 'bg-slate-200 text-slate-400',
                )}
                onClick={send}
              >
                <span key={sending ? 'sending' : 'idle'} className="animate-[assistant-pop_160ms_ease-out] motion-reduce:animate-none">
                  {sending ? <Spinner className="border-white/40 border-t-white" /> : <SendIcon />}
                </span>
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
  // while the conversation is open the answer should show up in it without closing and opening again
  useSupportPolling(refreshAll, open ? 8000 : 20000, enabled && (anyOpen || open));
};

/** A request is in progress: the small orange dot on «دستیار». */
export const useDoctorAssistantBusy = () => useDoctorAssistant(state => state.requests.some(r => r.status === 'working'));

/** Above the bar, while it is closed: the assistant's answer when it comes. */
export const DoctorAssistantNotice = () => {
  const { notice, openBar } = useDoctorAssistant();
  if (!notice) return null;
  return (
    <div
      role="status"
      className={classNames(
        'pointer-events-auto absolute inset-x-0 bottom-full mb-2 flex items-center gap-2.5 rounded-[20px] bg-white px-3.5 py-3 text-[12.5px] leading-[1.75] text-slate-600 animate-[assistant-in_200ms_cubic-bezier(0.2,0,0,1)]',
        CARD_SHADOW,
      )}
    >
      <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-green-100 text-green-700">
        ✓
      </span>
      <div className="min-w-0 flex-1">
        <b className="block text-[13px] text-slate-900">{notice.title}</b>
        {notice.body ? <span className="line-clamp-2">{notice.body}</span> : null}
      </div>
      <button type="button" className="shrink-0 whitespace-nowrap text-[13px] font-bold text-primary" onClick={openBar}>
        دیدن
      </button>
    </div>
  );
};

export default DoctorAssistantLayer;

/** For specs. */
export const __test = { pageLabelOf };
