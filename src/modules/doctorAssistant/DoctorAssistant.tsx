import useSheetHistory from '@/common/hooks/useSheetHistory';
import haptic from '@/common/utils/haptics';
import classNames from '@/common/utils/classNames';
import { useSupportPolling } from '@/modules/hami/app/support/useSupportPolling';
import { useRouter } from 'next/router';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AssistantAttachment, AssistantMessage, VOICE_ONLY_BODY } from './api';
import { badgeOf, useDoctorAssistant } from './store';

/**
 * «دستیار» in the doctor's bottom bar (owner-approved design v4 «الف», 2026-11-22 — /workspace/work/doctor-assistant/v4.html):
 * one tap grows the bar, where it stands, into one plain white surface (no outline) over the dimmed page;
 * a single round button is the mic while the box is empty and «send» once there is something to send.
 * The agent does the request a few minutes later and the notice above the bar says so.
 * The first time it opens on the empty composer; after that straight into the conversation, which the doctor
 * just continues (owner, 2026-11-22).
 */

const SUGGESTIONS = ['مرخصی می‌خواهم', 'ساعت کاری را عوض کن', 'نوبت‌دهی را موقت ببند'];
/** Samsung's keyboard toolbar sits ~15px over what visualViewport reports (measured on an S24 FE): the surface pads past it. */
const KEYBOARD_TOOLBAR = 16;
/** How long closing plays before the layer leaves (backdrop fades, the surface sinks back into the bar). */
const EXIT_MS = 220;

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

const SPHERE_DOTS = 46;
/** Points spread evenly over a sphere (Fibonacci lattice), unit radius. */
const SPHERE = Array.from({ length: SPHERE_DOTS }, (_, i) => {
  const y = 1 - (i / (SPHERE_DOTS - 1)) * 2;
  const r = Math.sqrt(1 - y * y);
  const t = i * Math.PI * (3 - Math.sqrt(5));
  return [Math.cos(t) * r, y, Math.sin(t) * r] as const;
});

/**
 * Where each dot goes when the globe becomes «؟» (in the 24-unit box): most along the hook — an arc, then down to the
 * stem — the last few clustered into the dot below. RTL-neutral: the Persian «؟» is the mirrored hook.
 */
const QUESTION = (() => {
  const R = 4.6;
  const [cx, cy] = [12, 8.6];
  // Persian «؟» is the mirrored «?»: the arc starts lower right, goes over the top, comes down the left …
  const arcAt = (a: number): [number, number] => [cx + Math.cos(a) * R, cy - Math.sin(a) * R];
  const [a0, a1] = [-0.15 * Math.PI, 1.2 * Math.PI];
  const end = arcAt(a1);
  const foot: [number, number] = [12, 15.2];
  const n = SPHERE_DOTS - 7;
  const hook: [number, number][] = Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1);
    if (t < 0.7) return arcAt(a0 + (t / 0.7) * (a1 - a0));
    // … and back in to the stem's foot
    const u = (t - 0.7) / 0.3;
    return [end[0] + (foot[0] - end[0]) * u, end[1] + (foot[1] - end[1]) * u];
  });
  const dot: [number, number][] = Array.from({ length: 7 }, (_, i) => {
    const a = (i / 6) * Math.PI * 2;
    return i === 0 ? [12, 19.4] : [12 + Math.cos(a) * 1.1, 19.4 + Math.sin(a) * 1.1];
  });
  return [...hook, ...dot];
})();

export type GlobeMode = 'idle' | 'busy' | 'done' | 'question' | 'offline';

/** Each state: how fast it turns, its colour, and how it breathes (radius swing, per second). */
const GLOBE_LOOK: Record<GlobeMode, { spin: number; color: string; breathe: number; rate: number; dim: number }> = {
  idle: { spin: 0.45, color: '#334155', breathe: 0, rate: 0, dim: 1 },
  busy: { spin: 2.6, color: '#3861fb', breathe: 0.1, rate: 1.4, dim: 1 },
  done: { spin: 0.35, color: '#16a34a', breathe: 0.07, rate: 0.7, dim: 1 },
  question: { spin: 0.3, color: '#3861fb', breathe: 0, rate: 0, dim: 1 },
  offline: { spin: 0, color: '#94a3b8', breathe: 0, rate: 0, dim: 0.55 },
};

/**
 * The assistant's mark (owner, 2026-11-22, his reference: a white button with a grey dotted globe), and the way it
 * tells its state — the globe itself, no badge (owner: «خود کره نمیشه حالت‌های مختلف داشته باشه؟»):
 * idle: grey, turning slowly · busy: blue, turning fast and breathing (at work) · done: green, a gentle pulse (an
 * answer is waiting) · question: the dots leave the globe and form «؟» (it is waiting for the doctor) · offline: pale
 * and still. Dots nearer the eye are bigger and darker, so it reads as a sphere. Still under prefers-reduced-motion.
 */
export const AssistantGlobe = ({ size = 30, mode = 'idle' }: { size?: number; mode?: GlobeMode }) => {
  const dotsRef = useRef<(SVGCircleElement | null)[]>([]);
  const modeRef = useRef(mode);
  modeRef.current = mode;
  useEffect(() => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let angle = 0.6;
    let morph = modeRef.current === 'question' ? 1 : 0;
    let frame = 0;
    let last = performance.now();
    const tilt = 0.42;
    const draw = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const look = GLOBE_LOOK[modeRef.current];
      angle += dt * look.spin;
      // into «؟» and back over ~0.5s
      const target = modeRef.current === 'question' ? 1 : 0;
      morph += Math.sign(target - morph) * Math.min(Math.abs(target - morph), dt * 2.2);
      const ease = morph * morph * (3 - 2 * morph);
      const radius = 9.2 * (1 - look.breathe + look.breathe * Math.cos((now / 1000) * Math.PI * 2 * look.rate));
      const ca = Math.cos(angle);
      const sa = Math.sin(angle);
      const ct = Math.cos(tilt);
      const st = Math.sin(tilt);
      // a little hop of the «؟», like a knock
      const hop = ease > 0.99 ? Math.max(0, Math.sin((now / 1000) * Math.PI * 1.4)) ** 6 * -1.2 : 0;
      SPHERE.forEach(([x, y, z], i) => {
        const dot = dotsRef.current[i];
        if (!dot) return;
        const x1 = x * ca + z * sa;
        const z1 = -x * sa + z * ca;
        const y2 = y * ct - z1 * st;
        const z2 = y * st + z1 * ct;
        const depth = (z2 + 1) / 2; // 0 far … 1 near
        const [qx, qy] = QUESTION[i];
        const cx = 12 + x1 * radius;
        const cy = 12 + y2 * radius;
        dot.setAttribute('cx', (cx + (qx - cx) * ease).toFixed(2));
        dot.setAttribute('cy', (cy + (qy + hop - cy) * ease).toFixed(2));
        dot.setAttribute('r', ((0.45 + depth * 0.95) * (1 - ease) + 1.05 * ease).toFixed(2));
        dot.setAttribute('opacity', (((0.18 + depth * 0.82) * (1 - ease) + ease) * look.dim).toFixed(2));
      });
      if (!reduce || morph !== target) frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [mode]);
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden
      className="transition-colors duration-500"
      style={{ color: GLOBE_LOOK[mode].color }}
    >
      {SPHERE.map((_, i) => (
        <circle
          key={i}
          ref={el => {
            dotsRef.current[i] = el;
          }}
          r="0"
          cx="12"
          cy="12"
          fill="currentColor"
        />
      ))}
    </svg>
  );
};

/** Whether the phone is online (the globe goes pale and still without a connection). */
const useOnline = () => {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine !== false);
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  return online;
};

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
  /** the microphone's live level, for the meter that shows it is really listening */
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const audioRef = useRef<AudioContext | null>(null);
  const startedRef = useRef(0);

  useEffect(() => {
    if (!recording) return undefined;
    const t = window.setInterval(() => setSeconds(Math.round((Date.now() - startedRef.current) / 1000)), 500);
    return () => window.clearInterval(t);
  }, [recording]);

  useEffect(
    () => () => {
      recorderRef.current?.stop();
      audioRef.current?.close().catch(() => undefined);
    },
    [],
  );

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
      try {
        const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new Ctx();
        const node = ctx.createAnalyser();
        node.fftSize = 256;
        node.smoothingTimeConstant = 0.6;
        ctx.createMediaStreamSource(stream).connect(node);
        // Chrome may start it suspended once the tap's gesture has passed (the permission prompt): no levels then
        ctx.resume().catch(() => undefined);
        audioRef.current = ctx;
        setAnalyser(node);
      } catch {
        // no Web Audio: the timer alone shows it records
      }
      recorder.ondataavailable = e => e.data.size && chunks.push(e.data);
      recorder.onstop = () => {
        stream.getTracks().forEach(track => track.stop());
        audioRef.current?.close().catch(() => undefined);
        audioRef.current = null;
        setAnalyser(null);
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

  return { supported, recording, seconds, analyser, toggle };
};

const METER_BARS = 32;

/**
 * Bars that follow the doctor's voice while recording (owner: «طبق صوت تکون بخوره» — so they know it is listening).
 * Newest level enters on the right and scrolls left; drawn straight to the DOM each frame, no re-render.
 */
const VoiceMeter = ({ analyser }: { analyser: AnalyserNode | null }) => {
  const barsRef = useRef<(HTMLSpanElement | null)[]>([]);
  useEffect(() => {
    if (!analyser) return undefined;
    const data = new Uint8Array(analyser.fftSize);
    const levels = new Array(METER_BARS).fill(0.08);
    let frame = 0;
    let last = 0;
    const draw = (now: number) => {
      frame = window.requestAnimationFrame(draw);
      if (now - last < 50) return;
      last = now;
      analyser.getByteTimeDomainData(data);
      let sum = 0;
      for (let i = 0; i < data.length; i++) sum += ((data[i] - 128) / 128) ** 2;
      const level = Math.min(1, Math.sqrt(sum / data.length) * 4.5);
      levels.shift();
      levels.push(Math.max(0.08, level));
      barsRef.current.forEach((bar, i) => {
        if (bar) bar.style.transform = `scaleY(${levels[i]})`;
      });
    };
    frame = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(frame);
  }, [analyser]);

  return (
    <span aria-hidden dir="ltr" className="flex h-9 flex-1 items-center justify-between gap-[3px]">
      {Array.from({ length: METER_BARS }, (_, i) => (
        <span
          key={i}
          ref={el => {
            barsRef.current[i] = el;
          }}
          className={classNames(
            'block h-full w-[3px] origin-center rounded-full bg-primary transition-transform duration-75',
            !analyser && 'animate-pulse',
          )}
          style={{ transform: 'scaleY(0.08)' }}
        />
      ))}
    </span>
  );
};

const PlayIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden>
    <path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z" fill="currentColor" />
  </svg>
);
const PauseIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden>
    <rect x="6" y="4" width="4" height="16" rx="1.5" fill="currentColor" />
    <rect x="14" y="4" width="4" height="16" rx="1.5" fill="currentColor" />
  </svg>
);

/** A fixed «waveform» per voice note (from its url), so each one looks its own and stays the same. */
const waveOf = (seed: string, n: number) => {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return Array.from({ length: n }, (_, i) => {
    h = Math.imul(h ^ (i + 1), 16777619);
    return 0.25 + (((h >>> 0) % 1000) / 1000) * 0.75;
  });
};

/** A voice note in the conversation: play/pause, the bars fill as it plays, the time counts. */
const VoicePlayer = ({ url }: { url: string }) => {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [current, setCurrent] = useState(0);
  const wave = useRef(waveOf(url.split('?')[0], 28)).current;

  const toggle = () => {
    const a = audioRef.current;
    if (!a) return;
    haptic('selection');
    if (a.paused) {
      // one voice at a time
      document.querySelectorAll<HTMLAudioElement>('audio[data-assistant-voice]').forEach(other => other !== a && other.pause());
      a.play().catch(() => setPlaying(false));
    } else a.pause();
  };

  return (
    // like every audio player (and Telegram in Persian): play on the left, filling left to right
    <div dir="ltr" className="flex min-w-[200px] items-center gap-2.5 py-0.5">
      <button
        type="button"
        aria-label={playing ? 'توقف پیام صوتی' : 'پخش پیام صوتی'}
        className={classNames(
          'press flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-transform active:scale-90',
          'bg-primary text-white',
        )}
        onClick={toggle}
      >
        <span key={playing ? 'pause' : 'play'} className="animate-[assistant-pop_160ms_ease-out] motion-reduce:animate-none">
          {playing ? <PauseIcon /> : <PlayIcon />}
        </span>
      </button>
      <div className="min-w-0 flex-1">
        <span className="flex h-6 items-center gap-[2px]" aria-hidden>
          {wave.map((v, i) => (
            <span
              key={i}
              className={classNames(
                'block w-[3px] rounded-full transition-colors duration-150',
                i / wave.length < progress ? 'bg-primary' : 'bg-slate-300',
              )}
              style={{ height: `${Math.round(v * 100)}%` }}
            />
          ))}
        </span>
        <span className="mt-0.5 block text-[11px] leading-4 text-slate-500">
          {clock(Math.round(playing || current ? current : duration))}
        </span>
      </div>
      <audio
        ref={audioRef}
        data-assistant-voice=""
        src={url}
        preload="metadata"
        onLoadedMetadata={e => Number.isFinite(e.currentTarget.duration) && setDuration(e.currentTarget.duration)}
        onDurationChange={e => Number.isFinite(e.currentTarget.duration) && setDuration(e.currentTarget.duration)}
        onTimeUpdate={e => {
          const a = e.currentTarget;
          setCurrent(a.currentTime);
          if (Number.isFinite(a.duration) && a.duration > 0) setProgress(a.currentTime / a.duration);
        }}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setProgress(0);
          setCurrent(0);
        }}
      />
    </div>
  );
};

/** The voice note waiting in the composer, playable before it is sent. */
const VoiceDraft = ({ blob }: { blob: Blob }) => {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return url ? (
    <div className="min-w-0 flex-1">
      <VoicePlayer url={url} />
    </div>
  ) : null;
};

/** Full screen photo, over everything; a tap, ✕ or Back closes it (Back closes the photo first, then the assistant). */
const ImageViewer = ({ src, onClose }: { src: string; onClose: () => void }) => {
  useSheetHistory(true, onClose, 'photo');
  return (
    <div
      role="dialog"
      aria-label="عکس"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/90 p-4 animate-[assistant-fade_180ms_ease-out] motion-reduce:animate-none"
      onClick={onClose}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt=""
        className="max-h-full max-w-full rounded-xl object-contain animate-[assistant-pop_220ms_cubic-bezier(0.2,0,0,1)] motion-reduce:animate-none"
      />
      <button
        type="button"
        aria-label="بستن عکس"
        className="absolute left-4 top-[calc(env(safe-area-inset-top)_+_12px)] flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-xl text-white"
      >
        ✕
      </button>
    </div>
  );
};

const isAudio = (a: AssistantAttachment) => a.mimetype.startsWith('audio/') || /\.(webm|m4a|ogg|mp3|wav|aac)(\?|$)/i.test(a.name);
const isImage = (a: AssistantAttachment) => a.mimetype.startsWith('image/') || /\.(jpe?g|png|webp|gif|heic)(\?|$)/i.test(a.name);

/** One message: its text, and what came with it — a voice note plays here, a photo opens full screen, a file opens. */
const timeOf = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit', hour12: false });
};

/**
 * One message, drawn like the conversations chat (owner: «عین خود چت در قسمت گفتگوها»): the doctor's in light blue on
 * the right, the assistant's in white on the left, 17px corners, 6px between messages of one run, a tail on the last of
 * a run, and the time small at the end.
 */
const MessageBubble = ({
  message,
  onImage,
  grouped,
  last,
}: {
  message: AssistantMessage;
  onImage: (src: string) => void;
  grouped: boolean;
  last: boolean;
}) => {
  const files = message.attachments ?? [];
  const voices = files.filter(isAudio);
  const images = files.filter(a => !isAudio(a) && isImage(a));
  const others = files.filter(a => !isAudio(a) && !isImage(a));
  const text = voices.length && message.body === VOICE_ONLY_BODY ? '' : message.body;
  const mine = message.mine;
  const mediaOnly = images.length > 0 && !text && !voices.length;
  const time = timeOf(message.createdAt);
  return (
    <div
      className={classNames(
        'relative max-w-[calc(100%_-_36px)] break-words rounded-[17px] text-[14px] leading-[18.75px] text-slate-900 shadow-[0_0.5px_1px_rgba(0,0,0,0.24)]',
        mine ? 'self-start bg-[#dbeafe]' : 'self-end bg-white',
        grouped && (mine ? 'rounded-ss-[6px]' : 'rounded-se-[6px]'),
        last &&
          !mediaOnly &&
          (mine ? 'assistant-tail assistant-tail--out rounded-es-none' : 'assistant-tail assistant-tail--in rounded-ee-none'),
        !last && (mine ? 'rounded-es-[6px]' : 'rounded-ee-[6px]'),
        mediaOnly ? 'overflow-hidden p-1' : 'px-[10px] py-[7px]',
      )}
    >
      {images.length > 0 && (
        <div className={classNames('grid gap-1', images.length > 1 && 'grid-cols-2', (text || voices.length) && '-mx-1.5 -mt-0.5 mb-1.5')}>
          {images.map(img => (
            <button
              key={img.url}
              type="button"
              aria-label="دیدن عکس"
              className="press block overflow-hidden rounded-[14px]"
              onClick={() => onImage(img.url)}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={img.thumb || img.url} alt="" loading="lazy" className="block max-h-56 w-full object-cover" />
            </button>
          ))}
        </div>
      )}
      {voices.map(v => (
        <VoicePlayer key={v.url} url={v.url} />
      ))}
      {text && (
        <p className="m-0 whitespace-pre-line">
          {text}
          {/* room for the time on the last line, as in the conversations chat */}
          {time && <span aria-hidden className="inline-block w-[42px]" />}
        </p>
      )}
      {others.map(f => (
        <a
          key={f.url}
          href={f.url}
          target="_blank"
          rel="noreferrer"
          className="mt-1 flex items-center gap-2 rounded-xl bg-black/[0.05] px-2.5 py-1.5 text-xs text-slate-700 no-underline"
        >
          <span aria-hidden>📎</span>
          <span className="truncate">{f.name || 'فایل'}</span>
        </a>
      ))}
      {time && (
        <span
          className={classNames(
            'pointer-events-none absolute bottom-[5px] end-[9px] text-[11.5px] leading-4',
            mediaOnly ? 'rounded-full bg-black/50 px-1.5 text-white' : mine ? 'text-primary/70' : 'text-slate-400',
          )}
        >
          {time}
        </span>
      )}
    </div>
  );
};

/**
 * Opening, in order (owner: «اول این محو شدن اتفاق بیفتد با انیمیشن، سپس …»): the frosted glass rises from the bottom,
 * then the field (170ms), then the conversation from the newest message upward — each a beat after the one below it.
 */
const CONTENT_MS = 260;
const STEP_MS = 55;
const CASCADE = 6;

/**
 * The conversation, instant: it sits on the glass right down to the field, newest at the bottom, no higher than the
 * middle of the screen. Earlier messages are a scroll away; only the top edge fades, and only while something is up
 * there. Nothing above the field is ever faded or cut (owner: «بالای اینپوت فید نباشه»).
 * No handle, no header, no avatar on every message (owner: «اون خط بالا … خوب نیست», «کره تکرار شده خوب نیست»).
 */
const Conversation = () => {
  const thread = useDoctorAssistant(state => state.thread);
  const working = useDoctorAssistant(state => state.requests[0]?.status === 'working');
  const scrollRef = useRef<HTMLDivElement>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const [moreAbove, setMoreAbove] = useState(false);
  const all = thread ? [...thread.earlier, ...thread.messages] : [];
  const initialCount = useRef(all.length);
  const answers = all.filter(m => !m.mine).length;
  const answersSeen = useRef(answers);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: initialCount.current === all.length ? 'auto' : 'smooth' });
  }, [all.length, working]);

  useEffect(() => {
    // the keyboard (or a rotation) changes the room: keep the newest message in view
    const el = scrollRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => {
      el.scrollTop = el.scrollHeight;
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    // the assistant answered while the conversation is open
    if (answers > answersSeen.current) haptic('success');
    answersSeen.current = answers;
  }, [answers]);

  return (
    <>
      <div
        ref={scrollRef}
        aria-live="polite"
        onScroll={e => setMoreAbove(e.currentTarget.scrollTop > 4)}
        className="-mx-1 mb-2 max-h-[46vh] min-h-0 overflow-y-auto overscroll-contain px-1 pt-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        style={
          moreAbove
            ? {
                WebkitMaskImage: 'linear-gradient(to bottom, transparent 0, #000 56px)',
                maskImage: 'linear-gradient(to bottom, transparent 0, #000 56px)',
              }
            : undefined
        }
      >
        <div className="flex flex-col">
          {all.map((m, i) => {
            // there when it opened: rises from the newest upward; arrived later: on its own, at once
            const fromNewest = initialCount.current - 1 - i;
            const delay = CONTENT_MS + (working ? STEP_MS : 0) + Math.min(fromNewest, CASCADE) * STEP_MS;
            return (
              <div
                // positions are stable (the conversation only grows), so a message keeps its node when the server's copy replaces ours
                key={i}
                className={classNames(
                  'flex flex-col animate-[assistant-bubble_300ms_cubic-bezier(0.2,0,0,1)_both] motion-reduce:animate-none',
                  i === 0 ? '' : all[i - 1].mine === m.mine ? 'mt-1.5' : 'mt-2',
                )}
                style={fromNewest >= 0 ? { animationDelay: `${delay}ms` } : undefined}
              >
                <MessageBubble
                  message={m}
                  onImage={setViewing}
                  grouped={i > 0 && all[i - 1].mine === m.mine}
                  last={all[i + 1]?.mine !== m.mine}
                />
              </div>
            );
          })}
          {working && (
            <span
              className="mt-2 inline-flex items-center gap-2 self-end rounded-full bg-white px-3 py-1.5 text-[12px] leading-5 text-slate-600 shadow-[0_0.5px_1px_rgba(0,0,0,0.24)] animate-[assistant-bubble_260ms_cubic-bezier(0.2,0,0,1)_both] motion-reduce:animate-none"
              style={{ animationDelay: `${CONTENT_MS}ms` }}
            >
              روی درخواستتان کار می‌کنم
              <span aria-hidden className="flex gap-[3px]">
                {[0, 1, 2].map(d => (
                  <i
                    key={d}
                    className="h-[5px] w-[5px] rounded-full bg-slate-400 animate-[assistant-typing_1.2s_ease-in-out_infinite] motion-reduce:animate-none"
                    style={{ animationDelay: `${d * 160}ms` }}
                  />
                ))}
              </span>
            </span>
          )}
        </div>
      </div>
      {viewing && <ImageViewer src={viewing} onClose={() => setViewing(null)} />}
    </>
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

const PILL_SHADOW = 'shadow-[0_1px_3px_rgb(15_23_42_/_0.08),0_8px_24px_rgb(15_23_42_/_0.08)]';

/**
 * «دستیار», instant: the panel stays where it is; a light frosted glass rises from the bottom, the conversation sits on
 * it right down to a one-line pill for what the doctor writes, its round button beside it (mic while empty, send once
 * there is something, stop while recording). A tap anywhere on the panel, or Back, closes it.
 */
export const DoctorAssistantLayer = () => {
  const router = useRouter();
  const { open, draft, voice, sending, error, thread, closeBar, setDraft, setVoice, submit } = useDoctorAssistant();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const keyboard = useKeyboardInset(open);
  // Back (the phone's button or the browser's) closes the assistant, like every sheet in the app
  useSheetHistory(open, closeBar, 'assistant');
  const leaving = useLeaving(open);
  const mic = useVoiceRecorder();
  const chatting = Boolean(thread);

  useEffect(() => {
    if (!open) return undefined;
    inputRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeBar();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, closeBar]);

  useEffect(() => {
    // sent: the field shrinks back to one line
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
  // delays written out: Tailwind only builds class names it can read whole (170ms = after the glass)
  const enter = 'animate-[assistant-bar_300ms_cubic-bezier(0.2,0,0,1)_170ms_both]';
  const exit = 'animate-[assistant-bar-out_180ms_cubic-bezier(0.4,0,1,1)_both]';

  return createPortal(
    <div className={classNames('fixed inset-0 z-[60] md:hidden', leaving && 'pointer-events-none')} dir="rtl">
      {/* the panel stays; a tap on it closes the assistant */}
      <button type="button" aria-label="بستن دستیار" className="absolute inset-0 h-full w-full cursor-default" onClick={closeBar} />
      <div
        className="pointer-events-none absolute inset-x-0 top-0 flex flex-col justify-end px-[clamp(12px,calc(20vw_-_52px),24px)] pt-[calc(env(safe-area-inset-top)_+_24vh)] [&>*]:pointer-events-auto"
        style={
          keyboard
            ? { bottom: keyboard, paddingBottom: 8 + KEYBOARD_TOOLBAR }
            : { bottom: 0, paddingBottom: 'calc(12px + env(safe-area-inset-bottom))' }
        }
      >
        <div className="relative isolate flex min-h-0 flex-col">
          {/* the frosted glass sits right behind the conversation and the field — nearly opaque there, so the panel never
              reads through a message (owner: «خیلی تفکیک سخته») — and fades out only in a short band above the first one */}
          <span
            aria-hidden
            className={classNames(
              'pointer-events-none absolute -bottom-[200px] -top-[88px] left-[calc(-1*clamp(12px,calc(20vw_-_52px),24px))] right-[calc(-1*clamp(12px,calc(20vw_-_52px),24px))] -z-10 backdrop-blur-[16px] motion-reduce:animate-none',
              leaving
                ? 'animate-[assistant-glass-out_220ms_cubic-bezier(0.4,0,1,1)_both]'
                : 'animate-[assistant-glass_420ms_cubic-bezier(0.2,0,0,1)_both]',
            )}
            style={{
              background: 'rgb(244 246 250 / 0.94)',
              WebkitMaskImage: 'linear-gradient(to bottom, transparent 0, #000 88px)',
              maskImage: 'linear-gradient(to bottom, transparent 0, #000 88px)',
            }}
          />
          {chatting ? (
            <Conversation />
          ) : draft.trim() ? null : (
            <div className={classNames('mb-2.5 flex flex-wrap gap-1.5', leaving && 'animate-[assistant-fade-out_200ms_ease-in_both]')}>
              {SUGGESTIONS.map((s, i) => (
                <button
                  key={s}
                  type="button"
                  className="press shrink-0 rounded-full bg-white px-3 py-[7px] text-[12.5px] text-slate-700 shadow-[0_1px_3px_rgb(15_23_42_/_0.08),0_4px_12px_rgb(15_23_42_/_0.05)] animate-[assistant-in_240ms_cubic-bezier(0.2,0,0,1)_both] motion-reduce:animate-none"
                  style={{ animationDelay: `${CONTENT_MS + i * STEP_MS}ms` }}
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

          {error && (
            <p
              key={error}
              className="m-0 mb-1.5 px-2 text-xs text-red-600 animate-[assistant-shake_320ms_ease-in-out] motion-reduce:animate-none"
            >
              {error}
            </p>
          )}
          <div className="flex shrink-0 items-end gap-2">
            <div
              className={classNames(
                'min-w-0 flex-1 origin-bottom-left rounded-[24px] bg-white px-4 motion-reduce:animate-none',
                PILL_SHADOW,
                leaving ? exit : enter,
              )}
            >
              {mic.recording ? (
                <div
                  className="flex h-12 items-center gap-2.5 animate-[assistant-in_180ms_cubic-bezier(0.2,0,0,1)] motion-reduce:animate-none"
                  aria-live="polite"
                >
                  <span className="flex shrink-0 items-center gap-1.5 text-[13px] font-bold tabular-nums text-red-500">
                    <i aria-hidden className="h-2 w-2 animate-pulse rounded-full bg-red-500 motion-reduce:animate-none" />
                    {clock(mic.seconds)}
                  </span>
                  <VoiceMeter analyser={mic.analyser} />
                </div>
              ) : voice ? (
                // recorded, not sent yet: listen first, or throw it away
                <div className="flex h-12 items-center gap-1 animate-[assistant-pop_220ms_cubic-bezier(0.2,0,0,1)] motion-reduce:animate-none">
                  <VoiceDraft blob={voice.blob} />
                  <button
                    type="button"
                    aria-label="حذف پیام صوتی"
                    className="press -me-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-400"
                    onClick={() => setVoice(null)}
                  >
                    ✕
                  </button>
                </div>
              ) : (
                <textarea
                  ref={inputRef}
                  rows={1}
                  value={draft}
                  aria-label={chatting ? 'پیام شما' : 'درخواست شما'}
                  placeholder={chatting ? 'پیام به دستیار…' : 'چه کاری برایتان انجام بدهم؟'}
                  className="block w-full resize-none bg-transparent py-[11px] text-[15px] leading-[26px] text-slate-900 outline-none placeholder:text-slate-400"
                  // no focus ring: the pill is the field (Chrome draws its own ring otherwise)
                  style={{ minHeight: 48, maxHeight: 140, outline: 'none', boxShadow: 'none' }}
                  onChange={e => {
                    setDraft(e.target.value);
                    e.target.style.height = 'auto';
                    e.target.style.height = `${Math.max(48, e.target.scrollHeight)}px`;
                  }}
                />
              )}
            </div>
            {action === 'stop' && (
              <button
                type="button"
                aria-label="پایان ضبط"
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-red-500 text-white animate-[assistant-pop_200ms_cubic-bezier(0.2,0,0,1),assistant-ring_1.4s_ease-out_200ms_infinite] motion-reduce:animate-none"
                onClick={mic.toggle}
              >
                <StopIcon />
              </button>
            )}
            {action === 'mic' && (
              <button
                type="button"
                aria-label="گفتن با صدا"
                className={classNames(
                  'press flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white text-slate-700 motion-reduce:animate-none',
                  PILL_SHADOW,
                  leaving ? exit : 'animate-[assistant-pop_260ms_cubic-bezier(0.2,0,0,1)_230ms_both]',
                )}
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
                  'press flex h-12 w-12 shrink-0 items-center justify-center rounded-full transition-[background-color,box-shadow,transform] duration-200 active:scale-90',
                  'animate-[assistant-pop_200ms_cubic-bezier(0.2,0,0,1)] motion-reduce:animate-none',
                  hasContent ? 'bg-primary text-white shadow-[0_4px_14px_rgb(56_97_251_/_0.35)]' : 'bg-slate-200 text-slate-400',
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
    // on opening, and as soon as the saved requests are read (after a reload): not 20s later at the first poll
    if (enabled && (anyOpen || open)) refreshAll();
  }, [enabled, open, anyOpen]); // eslint-disable-line react-hooks/exhaustive-deps
  // while the conversation is open the answer should show up in it without closing and opening again
  useSupportPolling(refreshAll, open ? 8000 : 20000, enabled && (anyOpen || open));
};

/** What waits on the assistant: unread answers («؟» for a question), or work in progress. */
export const useDoctorAssistantBadge = () => {
  const requests = useDoctorAssistant(state => state.requests);
  return badgeOf(requests);
};

const persianDigits = (n: number) => String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[+d]);

/**
 * «دستیار» is its own round button beside the bar, not a cell of it (owner, 2026-11-22, after Digikala's support
 * button): it is something always at hand, not a place to go. The composer grows out of it.
 * Its state is on it: a turning ring while a request is being done, a badge for unread answers («؟» for a question).
 */
export const DoctorAssistantFab = ({ className }: { className?: string }) => {
  const { open, openBar } = useDoctorAssistant();
  const badge = useDoctorAssistantBadge();
  const online = useOnline();
  const mode: GlobeMode = !online
    ? 'offline'
    : badge?.kind === 'unread'
    ? badge.question
      ? 'question'
      : 'done'
    : badge?.kind === 'working'
    ? 'busy'
    : 'idle';
  return (
    <div className={classNames('pointer-events-auto relative shrink-0', open && 'invisible', className)}>
      <DoctorAssistantHint />
      <DoctorAssistantNotice />
      <button
        type="button"
        aria-label="دستیار"
        data-assistant-anchor=""
        onClick={() => {
          haptic('selection');
          openBar();
        }}
        className="press relative flex h-[58px] w-[58px] items-center justify-center rounded-full border border-slate-100 bg-white text-slate-700 shadow-[0_4px_16px_rgb(0_0_0_/_0.10),0_1px_3px_rgb(0_0_0_/_0.06)] transition-transform active:scale-90"
      >
        <AssistantGlobe mode={mode} />
        {/* the state, for screen readers (the globe shows it) */}
        <span role="status" className="sr-only">
          {mode === 'busy'
            ? 'درخواست در حال انجام'
            : mode === 'question'
            ? 'دستیار از شما سؤالی پرسیده'
            : mode === 'done' && badge?.kind === 'unread'
            ? `${persianDigits(badge.count)} جواب تازه از دستیار`
            : ''}
        </span>
      </button>
    </div>
  );
};

/**
 * The assistant's answer while it is closed: a white bubble right above its button, the tail on the button — the
 * button itself is talking (owner, 2026-11-22, after the dark strip: «یک دیزاین خوب بده»). Title, one line of the
 * answer, and what to do; a tap anywhere on it opens the conversation. Like the app's own cards; covers nothing else.
 */
export const DoctorAssistantNotice = () => {
  const { notice, openBar } = useDoctorAssistant();
  if (!notice) return null;
  return (
    <button
      type="button"
      role="status"
      onClick={() => {
        haptic('selection');
        openBar();
      }}
      className="absolute bottom-[calc(100%_+_12px)] left-0 z-20 block w-[min(290px,calc(100vw_-_32px))] origin-bottom-left text-right animate-[assistant-bubble-in_300ms_cubic-bezier(0.2,0,0,1)_both] motion-reduce:animate-none"
    >
      <span className="relative block rounded-[18px] bg-white px-3.5 py-3 shadow-[0_10px_30px_rgb(15_23_42_/_0.16),0_1px_3px_rgb(15_23_42_/_0.08)]">
        <span className="block truncate text-[13px] font-bold leading-6 text-slate-900">{notice.title}</span>
        {notice.body ? <span className="block truncate text-[12px] leading-5 text-slate-500">{notice.body}</span> : null}
        <span className="mt-1.5 block text-[12.5px] font-bold leading-5 text-primary">{notice.question ? 'جواب دادن' : 'دیدن'}</span>
        {/* the tail, over the button's middle (29px from its left edge) */}
        <svg aria-hidden width="18" height="9" viewBox="0 0 18 9" className="absolute left-[20px] top-full -mt-px">
          <path d="M0 0h18c-3 0-5 1.4-6.8 4.2L9 8.2 6.8 4.2C5 1.4 3 0 0 0z" fill="#fff" />
        </svg>
      </span>
    </button>
  );
};

const HINT_TEXT = 'هر کاری در پنل دارید، اینجا بنویسید';
const HINT_DELAY_MS = 1500;
const HINT_SHOW_MS = 6000;
/** A doctor who never asked the assistant anything sees it now and then: at most this many times, a day apart. */
const HINT_MAX_INTRO = 3;
const HINT_INTRO_GAP_MS = 20 * 60 * 60 * 1000;
/** Pages where the doctor does by hand what the assistant could do: the hint shows there once each. */
const MANUAL_TASK_PAGES = [
  '/dashboard/apps/drapp/vacation',
  '/dashboard/apps/drapp/workhours',
  '/dashboard/apps/drapp/setting',
  '/dashboard/apps/drapp/service',
];

type HintMemory = { intro: number; last: number; pages: string[] };
const hintKey = (userId: string) => `doctor-assistant:hint:${userId}`;
const readHint = (userId: string): HintMemory => {
  try {
    const m = JSON.parse(localStorage.getItem(hintKey(userId)) || 'null');
    if (m && typeof m.intro === 'number')
      return { intro: m.intro, last: Number(m.last) || 0, pages: Array.isArray(m.pages) ? m.pages : [] };
  } catch {
    // unreadable: as if never shown
  }
  return { intro: 0, last: 0, pages: [] };
};

/**
 * When to point at «دستیار» (owner, 2026-11-22: the tooltip, «در شرایطی»): only while it is closed and nothing else
 * is above the bar, and either (1) on a page where the doctor is about to do by hand what the assistant can do —
 * once per page, or (2) for a doctor who has not asked it anything yet — up to three times, a day apart.
 * Pure, for the spec.
 */
export const hintReason = (
  pathname: string,
  hasRequests: boolean,
  memory: HintMemory,
  now: number,
): { kind: 'page'; page: string } | { kind: 'intro' } | null => {
  const page = MANUAL_TASK_PAGES.find(p => pathname.startsWith(p));
  if (page && !memory.pages.includes(page)) return { kind: 'page', page };
  if (!hasRequests && memory.intro < HINT_MAX_INTRO && now - memory.last > HINT_INTRO_GAP_MS) return { kind: 'intro' };
  return null;
};

/** The tooltip above the «دستیار» button. */
export const DoctorAssistantHint = () => {
  const router = useRouter();
  const { userId, open, notice, requests } = useDoctorAssistant();
  const [visible, setVisible] = useState(false);
  const hasRequests = requests.length > 0;

  useEffect(() => {
    setVisible(false);
    if (!userId || open || notice) return undefined;
    const reason = hintReason(router.pathname, hasRequests, readHint(userId), Date.now());
    if (!reason) return undefined;
    let hide = 0;
    const show = window.setTimeout(() => {
      const m = readHint(userId);
      const next = reason.kind === 'page' ? { ...m, pages: [...m.pages, reason.page] } : { ...m, intro: m.intro + 1, last: Date.now() };
      try {
        localStorage.setItem(hintKey(userId), JSON.stringify(next));
      } catch {
        // shown anyway; it may show again
      }
      setVisible(true);
      hide = window.setTimeout(() => setVisible(false), HINT_SHOW_MS);
    }, HINT_DELAY_MS);
    return () => {
      window.clearTimeout(show);
      window.clearTimeout(hide);
    };
  }, [userId, open, notice, hasRequests, router.pathname]);

  if (!visible || open) return null;
  // the button is at the screen's left edge: the tooltip opens to the right of it, its arrow over the button's middle
  return (
    <span role="tooltip" className="pointer-events-none absolute bottom-[calc(100%_+_10px)] left-0 z-20">
      <span className="block origin-bottom-left animate-[assistant-hint_2.2s_cubic-bezier(0.2,0,0,1)_both] motion-reduce:animate-none">
        <span className="relative block whitespace-nowrap rounded-[10px] bg-[#1f1f1f] px-3 py-2 text-[12px] font-medium leading-5 text-white shadow-[0_6px_20px_rgb(0_0_0_/_0.18)]">
          {HINT_TEXT}
          <i
            aria-hidden
            className="absolute left-[23px] top-full h-0 w-0 border-x-[6px] border-t-[6px] border-x-transparent border-t-[#1f1f1f]"
          />
        </span>
      </span>
    </span>
  );
};

export default DoctorAssistantLayer;

/** For specs. */
export const __test = { pageLabelOf };
