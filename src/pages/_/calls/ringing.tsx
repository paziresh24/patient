/**
 * صفحه‌ی زنگ تماس ورودی داخل WebView اپ اندروید (آدرس: /_/calls/ringing).
 * اپ بالای صفحه‌ی قفل این آدرس را باز می‌کند و با پل P24Call حرف می‌زند:
 *   - اپ وضعیت را می‌فرستد: { state, caller:{name,avatar}, video, title }
 *   - ما دکمه‌ها را می‌فرستیم: answer | decline | hangup | close
 * ورود لازم نیست و هیچ درخواستی به بک‌اند نمی‌رود. عمداً مستقل از چیدمان پیام‌رسان است تا فوری باز شود.
 * پاسخ و رد تماس مثل گوشی با کشیدن (به بالا یا هر سمت) انجام می‌شود؛ هیچ متن راهنمایی نشان داده نمی‌شود.
 */
import Head from 'next/head';
import { PointerEvent as ReactPointerEvent, useEffect, useRef, useState } from 'react';

type CallState = {
  state: string;
  video: boolean;
  caller: { name?: string; avatar?: string; icon?: string };
  title?: string;
};
type Bridge = { postMessage: (m: string) => void; onmessage: ((e: { data: string }) => void) | null };

const STATUS: Record<string, string> = {
  incoming: 'در حال زنگ خوردن…',
  screening: 'در حال بررسی تماس…',
  ongoing: 'در حال اتصال…',
  ended: 'تماس پایان یافت',
  declined: 'تماس رد شد',
  missed: 'تماس بی‌پاسخ',
};
const AUTO_CLOSE_MS = 2500;
const BUTTON = 72; // px
const ANSWER = '#30d158';
const DECLINE = '#ff3b30';
const TRIGGER_DRAG = 70; // px: کشیدن بیشتر از این (به هر سمت) تأیید می‌شود
const MAX_DRAG = 220;

// the same outline phone as the in-app call screen (VoiceCallOverlay / Hami's NativeRingingScreen)
const PHONE_PATH =
  'M21.97 18.33C21.97 18.69 21.89 19.06 21.72 19.42C21.55 19.78 21.33 20.12 21.04 20.44C20.55 20.98 20.01 21.37 19.4 21.62C18.8 21.87 18.15 22 17.45 22C16.43 22 15.34 21.76 14.19 21.27C13.04 20.78 11.89 20.12 10.75 19.29C9.6 18.45 8.51 17.52 7.47 16.49C6.44 15.45 5.51 14.36 4.68 13.22C3.86 12.08 3.2 10.94 2.72 9.81C2.24 8.67 2 7.58 2 6.54C2 5.86 2.12 5.21 2.36 4.61C2.6 4 2.98 3.44 3.51 2.94C4.15 2.31 4.85 2 5.59 2C5.87 2 6.15 2.06 6.4 2.18C6.66 2.3 6.89 2.48 7.07 2.74L9.39 6.01C9.57 6.26 9.7 6.49 9.79 6.71C9.88 6.92 9.93 7.13 9.93 7.32C9.93 7.56 9.86 7.8 9.72 8.03C9.59 8.26 9.4 8.5 9.16 8.74L8.4 9.53C8.29 9.64 8.24 9.77 8.24 9.93C8.24 10.01 8.25 10.08 8.27 10.16C8.3 10.24 8.33 10.3 8.35 10.36C8.53 10.69 8.84 11.12 9.28 11.64C9.73 12.16 10.21 12.69 10.73 13.22C11.27 13.75 11.79 14.24 12.32 14.69C12.84 15.13 13.27 15.43 13.61 15.61C13.66 15.63 13.72 15.66 13.79 15.69C13.87 15.72 13.95 15.73 14.04 15.73C14.21 15.73 14.34 15.67 14.45 15.56L15.21 14.81C15.46 14.56 15.7 14.37 15.93 14.25C16.16 14.11 16.39 14.04 16.64 14.04C16.83 14.04 17.03 14.08 17.25 14.17C17.47 14.26 17.7 14.39 17.95 14.56L21.26 16.91C21.52 17.09 21.7 17.3 21.81 17.55C21.91 17.8 21.97 18.05 21.97 18.33Z';

function PhoneIcon({ video, hangup }: { video?: boolean; hangup?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" style={hangup ? { transform: 'rotate(135deg)' } : undefined}>
      {video ? (
        <>
          <rect x="2" y="5" width="14" height="14" rx="3" />
          <path d="M22 7.5l-6 4.5 6 4.5v-9z" />
        </>
      ) : (
        <path d={PHONE_PATH} />
      )}
    </svg>
  );
}

/**
 * دکمهٔ گردی که مثل گوشی با کشیدن (به بالا یا هر سمت) فعال می‌شود. بدون متن و انیمیشن راهنما.
 */
function DragButton({
  color,
  label,
  disabled,
  onDone,
  onPull,
  children,
}: {
  color: string;
  label: string;
  disabled: boolean;
  onDone: () => void;
  onPull: (p: number) => void;
  children: React.ReactNode;
}) {
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const origin = useRef<{ x: number; y: number } | null>(null);
  const done = useRef(false);
  const crossed = useRef(false);

  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (disabled || done.current) return;
    origin.current = { x: e.clientX, y: e.clientY };
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!origin.current) return;
    let x = e.clientX - origin.current.x;
    let y = e.clientY - origin.current.y;
    const len = Math.hypot(x, y);
    if (len > MAX_DRAG) {
      x = (x / len) * MAX_DRAG;
      y = (y / len) * MAX_DRAG;
    }
    setPos({ x, y });
    const p = Math.min(Math.hypot(x, y) / TRIGGER_DRAG, 1);
    if (p >= 1 && !crossed.current) navigator.vibrate?.(25);
    crossed.current = p >= 1;
    onPull(p);
  };
  const up = () => {
    if (!origin.current) return;
    origin.current = null;
    setDragging(false);
    const len = Math.hypot(pos.x, pos.y);
    if (len >= TRIGGER_DRAG && !done.current) {
      done.current = true;
      setPos({ x: 0, y: 0 });
      onDone();
    } else {
      setPos({ x: 0, y: 0 });
      crossed.current = false;
      onPull(0);
    }
  };

  return (
    <div className="prg__act" style={{ opacity: disabled ? 0.35 : 1 }}>
      <div
        role="button"
        aria-label={label}
        className="prg__circle"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        style={{
          width: BUTTON,
          height: BUTTON,
          background: color,
          transform: `translate(${pos.x}px, ${pos.y}px)`,
          transition: dragging ? 'none' : 'transform .22s ease-out',
          boxShadow: `0 0 0 ${Math.min(Math.hypot(pos.x, pos.y) / 4, 22)}px ${color}33`,
        }}
      >
        {children}
      </div>
      <div>{label}</div>
    </div>
  );
}

export default function RingingPage() {
  const [pull, setPull] = useState<{ kind: 'answer' | 'decline'; p: number } | null>(null);
  const [chosen, setChosen] = useState<'answer' | 'decline' | null>(null);
  const [call, setCall] = useState<CallState>({ state: 'incoming', video: false, caller: {} });
  const bridgeRef = useRef<Bridge | undefined>(undefined);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('video') === '1') setCall(prev => ({ ...prev, video: true }));
    const bridge = (window as unknown as { P24Call?: Bridge }).P24Call;
    bridgeRef.current = bridge;
    const paint = (next: Partial<CallState>) => setCall(prev => ({ ...prev, ...next }));
    const onState = (e: Event) => paint(((e as CustomEvent).detail || {}) as Partial<CallState>);
    window.addEventListener('p24callstate', onState);
    if (bridge) {
      bridge.onmessage = e => {
        try {
          paint(JSON.parse(e.data));
        } catch {
          // ignore
        }
      };
      bridge.postMessage(JSON.stringify({ action: 'getState' }));
    }
    return () => window.removeEventListener('p24callstate', onState);
  }, []);

  const st = call.state;
  const ringing = st === 'incoming' || st === 'screening';
  const ended = st === 'ended' || st === 'declined' || st === 'missed';
  const send = (action: string) => bridgeRef.current?.postMessage(JSON.stringify({ action }));

  useEffect(() => {
    if (!ended) return undefined;
    const t = window.setTimeout(() => send('close'), AUTO_CLOSE_MS);
    return () => window.clearTimeout(t);
  }, [ended]);

  const name = call.caller?.name || call.title || 'تماس پذیرش۲۴';
  const photo = call.caller?.avatar || call.caller?.icon;
  const video = !!call.video;

  // صفحه و نوار وضعیت همرنگ صفحه: سفید برای صوتی، تیره برای تصویری (بدون فلش تیره)
  useEffect(() => {
    document.documentElement.classList.toggle('prg-page--video', video);
  }, [video]);

  return (
    <>
      <Head>
        <title>{name}</title>
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="theme-color" content={video ? '#0b1220' : '#ffffff'} />
        {/* تصویری: صفحه از اولین رنگ تیره باشد، نه سفید تا وقتی React بالا بیاید */}
        <script
          dangerouslySetInnerHTML={{
            __html: "if(/[?&]video=1(&|$)/.test(location.search))document.documentElement.classList.add('prg-page--video')",
          }}
        />
      </Head>
      <style jsx global>{`
        /* :root beats the bg-[#F2F2F2] class _document puts on body */
        html:root,
        html:root body {
          margin: 0;
          background: #ffffff;
          overscroll-behavior: none;
          touch-action: none;
        }
        html:root.prg-page--video,
        html:root.prg-page--video body {
          background: #0b1220;
        }
        /* the same look as the in-app call screen (CallScreenShell / Hami's nativeRinging.css) */
        .prg {
          --cg-bg: rgba(15, 23, 42, 0.06);
          --cg-bd: rgba(15, 23, 42, 0.06);
          --cg-fg: #0f172a;
          --cg-sub: #64748b;
          --cg-ring: rgba(56, 97, 251, 0.28);
          position: fixed;
          inset: 0;
          display: flex;
          flex-direction: column;
          align-items: center;
          overflow: hidden;
          color: var(--cg-fg);
          text-align: center;
          line-height: 1.5;
          padding: max(14px, env(safe-area-inset-top)) 16px max(28px, env(safe-area-inset-bottom));
          background: radial-gradient(120% 60% at 50% 42%, #eef2ff 0%, #f8f9fc 55%, #ffffff 100%);
          font-family: IRANSansXV, IRANSansX, Tahoma, sans-serif;
          user-select: none;
          -webkit-tap-highlight-color: transparent;
        }
        .prg *,
        .prg *::before,
        .prg *::after {
          box-sizing: border-box;
        }
        .prg--video {
          --cg-bg: rgba(255, 255, 255, 0.16);
          --cg-bd: rgba(255, 255, 255, 0.18);
          --cg-fg: #ffffff;
          --cg-sub: rgba(255, 255, 255, 0.75);
          --cg-ring: rgba(255, 255, 255, 0.2);
          background: radial-gradient(120% 60% at 50% 42%, #1c2740 0%, #111a2e 55%, #0b1220 100%);
        }
        .prg--video .prg__top {
          text-shadow: 0 1px 3px rgba(0, 0, 0, 0.55);
        }
        .prg__tint {
          position: absolute;
          inset: 0;
          pointer-events: none;
        }
        .prg__top {
          position: relative;
          display: flex;
          flex-direction: column;
          align-items: center;
          width: 100%;
          min-width: 0;
          padding: 2px 48px 0;
        }
        .prg__kind {
          font-size: 12px;
          line-height: 16px;
          color: var(--cg-sub);
        }
        .prg__name {
          margin: 0;
          max-width: 100%;
          overflow: hidden;
          white-space: nowrap;
          text-overflow: ellipsis;
          font-size: 22px;
          font-weight: 600;
          line-height: 32px;
          letter-spacing: -0.025em;
        }
        .prg__status {
          min-height: 20px;
          font-size: 13px;
          font-variant-numeric: tabular-nums;
          color: var(--cg-sub);
        }
        .prg__avatar-wrap {
          position: relative;
          flex: none;
          width: 152px;
          height: 152px;
          margin: auto 0;
        }
        .prg__avatar {
          position: relative;
          z-index: 1;
          width: 100%;
          height: 100%;
          border-radius: 50%;
          display: grid;
          place-items: center;
          overflow: hidden;
          background: linear-gradient(135deg, #6f8cff, #3861fb 55%, #2443c4);
          color: #fff;
          font-size: 56px;
          font-weight: 600;
          box-shadow: 0 0 0 6px rgba(56, 97, 251, 0.1), 0 18px 44px rgba(56, 97, 251, 0.35);
        }
        .prg--video .prg__avatar {
          box-shadow: 0 0 0 6px rgba(255, 255, 255, 0.08), 0 18px 44px rgba(0, 0, 0, 0.45);
        }
        .prg__avatar img {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }
        .prg__pulse {
          position: absolute;
          inset: 0;
          border-radius: 50%;
          border: 2px solid var(--cg-ring);
          animation: prg-pulse 2.2s ease-out infinite;
        }
        .prg__pulse:nth-child(2) {
          animation-delay: 0.7s;
        }
        .prg__pulse:nth-child(3) {
          animation-delay: 1.4s;
        }
        @keyframes prg-pulse {
          75%,
          100% {
            transform: scale(2);
            opacity: 0;
          }
        }
        /* bottom 54px = Hami's 24px + its consent line, so the buttons sit at the same thumb height */
        .prg__actions {
          position: relative;
          width: 100%;
          max-width: 360px;
          display: flex;
          justify-content: center;
          align-items: flex-start;
          gap: 28px;
          margin: 16px 0 54px;
        }
        .prg__act {
          flex: none;
          width: 84px;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 8px;
          padding: 0;
          border: 0;
          background: transparent;
          font: inherit;
          font-size: 12px;
          font-weight: 500;
          line-height: 16px;
          color: var(--cg-sub);
          transition: opacity 0.2s;
        }
        .prg__circle {
          position: relative;
          z-index: 2;
          width: 72px;
          height: 72px;
          border-radius: 50%;
          display: grid;
          place-items: center;
          color: #fff;
          touch-action: none;
        }
        .prg__circle svg {
          width: 26px;
          height: 26px;
          fill: none;
          stroke: currentColor;
          stroke-width: 1.5;
          stroke-linecap: round;
          stroke-linejoin: round;
          stroke-miterlimit: 10;
        }
        .prg__end {
          cursor: pointer;
          touch-action: manipulation;
        }
        .prg__end .prg__circle {
          background: ${DECLINE};
          transition: transform 0.2s ease-out;
        }
        .prg__end:active .prg__circle {
          transform: scale(0.9);
        }
        .prg__pill {
          position: relative;
          margin: 16px 0 54px;
          padding: 12px 36px;
          border-radius: 999px;
          border: 1px solid var(--cg-bd);
          background: var(--cg-bg);
          color: var(--cg-fg);
          font: inherit;
          font-size: 15px;
          font-weight: 500;
          cursor: pointer;
          -webkit-backdrop-filter: blur(40px) saturate(1.8);
          backdrop-filter: blur(40px) saturate(1.8);
        }
        @media (prefers-reduced-motion: reduce) {
          .prg__pulse {
            animation: none;
          }
        }
      `}</style>
      <div dir="rtl" className={`prg${video ? ' prg--video' : ''}`}>
        <div
          className="prg__tint"
          style={{
            background: (pull?.kind || chosen) === 'decline' ? DECLINE : ANSWER,
            opacity: pull ? pull.p * 0.35 : chosen ? 0.35 : 0,
            transition: pull ? 'none' : 'opacity .25s',
          }}
        />
        <div className="prg__top">
          <div className="prg__kind">{video ? 'تماس تصویری پذیرش۲۴' : 'تماس صوتی پذیرش۲۴'}</div>
          <h1 className="prg__name">{name}</h1>
          <div className="prg__status" role="status" aria-live="polite">
            {(ringing && chosen === 'answer' ? STATUS.ongoing : ringing && chosen === 'decline' ? STATUS.declined : STATUS[st]) || ''}
          </div>
        </div>

        <div className="prg__avatar-wrap">
          {ringing && [0, 1, 2].map(i => <span key={i} className="prg__pulse" />)}
          <div className="prg__avatar">
            {photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photo} alt="" onError={e => e.currentTarget.remove()} />
            ) : (
              name.replace(/^دکتر\s+/, '').charAt(0)
            )}
          </div>
        </div>

        {ringing && (
          <div dir="ltr" className="prg__actions">
            <DragButton
              color={ANSWER}
              label="پاسخ"
              disabled={(chosen !== null && chosen !== 'answer') || pull?.kind === 'decline'}
              onPull={p => setPull(p ? { kind: 'answer', p } : null)}
              onDone={() => {
                setChosen('answer');
                send('answer');
              }}
            >
              <PhoneIcon video={video} />
            </DragButton>
            <DragButton
              color={DECLINE}
              label="رد تماس"
              disabled={(chosen !== null && chosen !== 'decline') || pull?.kind === 'answer'}
              onPull={p => setPull(p ? { kind: 'decline', p } : null)}
              onDone={() => {
                setChosen('decline');
                send('decline');
              }}
            >
              <PhoneIcon hangup />
            </DragButton>
          </div>
        )}

        {(st === 'ongoing' || st === 'ended') && (
          <div className="prg__actions">
            <button type="button" className="prg__act prg__end" onClick={() => send('hangup')}>
              <span className="prg__circle">
                <PhoneIcon hangup />
              </span>
              پایان
            </button>
          </div>
        )}
        {st === 'missed' && (
          <button type="button" className="prg__pill" onClick={() => send('close')}>
            بستن
          </button>
        )}
      </div>
    </>
  );
}
