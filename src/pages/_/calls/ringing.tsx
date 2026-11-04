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
const TRIGGER_DRAG = 70; // px: کشیدن بیشتر از این (به هر سمت) تأیید می‌شود
const MAX_DRAG = 220;

function PhoneIcon({ video, hangup }: { video?: boolean; hangup?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="28"
      height="28"
      fill="none"
      stroke="#fff"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={hangup ? { transform: 'rotate(135deg)' } : undefined}
    >
      {video ? (
        <>
          <rect x="3" y="6" width="13" height="12" rx="2" />
          <path d="m16 10 5-3v10l-5-3" />
        </>
      ) : (
        <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" />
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
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        width: 110,
        opacity: disabled ? 0.35 : 1,
        transition: 'opacity .2s',
      }}
    >
      <div
        role="button"
        aria-label={label}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        style={{
          width: BUTTON,
          height: BUTTON,
          borderRadius: '50%',
          background: color,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          touchAction: 'none',
          transform: `translate(${pos.x}px, ${pos.y}px)`,
          transition: dragging ? 'none' : 'transform .22s ease-out',
          boxShadow: `0 0 0 ${Math.min(Math.hypot(pos.x, pos.y) / 4, 22)}px ${color}33, 0 8px 22px rgba(0,0,0,.4)`,
          zIndex: 2,
        }}
      >
        {children}
      </div>
      <div style={{ marginTop: 14, fontSize: 15, opacity: 0.9 }}>{label}</div>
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

  return (
    <>
      <Head>
        <title>{name}</title>
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
      </Head>
      <style jsx global>{`
        html,
        body {
          margin: 0;
          background: #0f1b3d;
          overscroll-behavior: none;
          touch-action: none;
        }
        @keyframes ringing-pulse {
          0% {
            transform: scale(1);
            opacity: 0.9;
          }
          100% {
            transform: scale(1.9);
            opacity: 0;
          }
        }
      `}</style>
      <div
        dir="rtl"
        style={{
          position: 'fixed',
          inset: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          color: '#fff',
          fontFamily: "IRANSansXV, IRANSansX, Tahoma, sans-serif",
          background: 'radial-gradient(120% 70% at 50% 0%, #3861fb 0%, #1c2f78 48%, #0f1b3d 100%)',
          paddingTop: 'max(28px, env(safe-area-inset-top))',
          paddingBottom: 'max(52px, env(safe-area-inset-bottom))',
          userSelect: 'none',
        }}
      >
        <div
          style={{
            position: 'absolute',
            inset: 0,
            pointerEvents: 'none',
            background: (pull?.kind || chosen) === 'decline' ? '#e5383b' : '#22c35e',
            opacity: pull ? pull.p * 0.35 : chosen ? 0.35 : 0,
            transition: pull ? 'none' : 'opacity .25s',
          }}
        />
        <div style={{ textAlign: 'center', padding: '0 24px', position: 'relative' }}>
          <div style={{ opacity: 0.75, fontSize: 14 }}>{video ? 'تماس تصویری پذیرش۲۴' : 'تماس صوتی پذیرش۲۴'}</div>
          <h1 style={{ margin: '10px 0 6px', fontSize: 28, fontWeight: 700 }}>{name}</h1>
          <div role="status" aria-live="polite" style={{ opacity: 0.8, fontSize: 16 }}>
            {(ringing && chosen === 'answer' ? STATUS.ongoing : ringing && chosen === 'decline' ? STATUS.declined : STATUS[st]) || ''}
          </div>
        </div>

        <div style={{ position: 'relative', marginTop: 48, width: 132, height: 132 }}>
          {ringing &&
            [0, 1, 2].map(i => (
              <span
                key={i}
                style={{
                  position: 'absolute',
                  inset: 0,
                  borderRadius: '50%',
                  border: '2px solid rgba(255,255,255,.35)',
                  animation: `ringing-pulse 2.2s ease-out ${i * 0.7}s infinite`,
                }}
              />
            ))}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              borderRadius: '50%',
              background: 'linear-gradient(135deg, #5b82ff, #3861fb)',
              color: '#fff',
              boxShadow: '0 8px 30px rgba(0,0,0,.35)',
              overflow: 'hidden',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 48,
              fontWeight: 700,
            }}
          >
            {photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={photo}
                alt=""
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                onError={e => e.currentTarget.remove()}
              />
            ) : (
              name.replace(/^دکتر\s+/, '').charAt(0)
            )}
          </div>
        </div>

        <div style={{ flex: 1 }} />

        {ringing && (
          <div style={{ width: '100%', padding: '0 36px', boxSizing: 'border-box' }}>
            <div dir="ltr" style={{ display: 'flex', justifyContent: 'space-around', alignItems: 'flex-end' }}>
              <DragButton
                color="#22c35e"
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
                color="#e5383b"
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
          </div>
        )}

        {(st === 'ongoing' || st === 'ended') && (
          <button
            type="button"
            onClick={() => send('hangup')}
            style={{
              width: 84,
              height: 84,
              borderRadius: '50%',
              background: '#e5383b',
              border: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
            aria-label="پایان"
          >
            <PhoneIcon hangup />
          </button>
        )}
        {st === 'missed' && (
          <button
            type="button"
            onClick={() => send('close')}
            style={{ color: '#fff', background: 'rgba(255,255,255,.14)', border: 0, borderRadius: 14, padding: '14px 36px', fontSize: 16 }}
          >
            بستن
          </button>
        )}
      </div>
    </>
  );
}
