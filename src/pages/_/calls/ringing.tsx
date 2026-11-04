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
const BUTTON = 76; // px
const TRIGGER_DRAG = 90; // px: کشیدن بیشتر از این (به هر سمت) تأیید می‌شود
const MAX_DRAG = 220;

function PhoneIcon({ video, hangup }: { video?: boolean; hangup?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="34"
      height="34"
      fill="none"
      stroke="#fff"
      strokeWidth="1.8"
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
 * دکمهٔ گردی که مثل گوشی با کشیدن (به بالا یا هر سمت) فعال می‌شود. بدون متن راهنما؛ فقط یک انیمیشن «کشیدن به بالا» دارد.
 */
function DragButton({
  color,
  label,
  disabled,
  onDone,
  children,
}: {
  color: string;
  label: string;
  disabled: boolean;
  onDone: () => void;
  children: React.ReactNode;
}) {
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const origin = useRef<{ x: number; y: number } | null>(null);
  const done = useRef(false);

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
  };
  const up = () => {
    if (!origin.current) return;
    origin.current = null;
    setDragging(false);
    if (Math.hypot(pos.x, pos.y) >= TRIGGER_DRAG && !done.current) {
      done.current = true;
      onDone();
    } else {
      setPos({ x: 0, y: 0 });
    }
  };

  const idle = !dragging && !done.current && pos.x === 0 && pos.y === 0;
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
        aria-hidden="true"
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          height: 44,
          opacity: idle && !disabled ? 1 : 0,
          transition: 'opacity .15s',
        }}
      >
        {[0, 1].map(i => (
          <svg
            key={i}
            width="26"
            height="14"
            viewBox="0 0 26 14"
            fill="none"
            stroke="#fff"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ animation: `ringing-up 1.4s ease-in-out ${i * 0.22}s infinite`, marginTop: -3 }}
          >
            <path d="M3 11 13 3l10 8" />
          </svg>
        ))}
      </div>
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
          transition: dragging ? 'none' : 'transform .22s ease',
          boxShadow: '0 8px 22px rgba(0,0,0,.4)',
          animation: idle ? 'ringing-bob 1.4s ease-in-out infinite' : 'none',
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
            opacity: 0.45;
          }
          100% {
            transform: scale(1.9);
            opacity: 0;
          }
        }
        @keyframes ringing-up {
          0% {
            opacity: 0;
            transform: translateY(8px);
          }
          50% {
            opacity: 0.95;
          }
          100% {
            opacity: 0;
            transform: translateY(-8px);
          }
        }
        @keyframes ringing-bob {
          0%,
          100% {
            transform: translateY(0);
          }
          50% {
            transform: translateY(-7px);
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
          fontFamily: 'inherit',
          background: 'radial-gradient(120% 70% at 50% 0%, #3b5bdb 0%, #1c2a66 45%, #0f1b3d 100%)',
          paddingTop: 'max(56px, env(safe-area-inset-top))',
          paddingBottom: 'max(36px, env(safe-area-inset-bottom))',
          userSelect: 'none',
        }}
      >
        <div style={{ textAlign: 'center', padding: '0 24px' }}>
          <div style={{ opacity: 0.8, fontSize: 15 }}>{video ? 'تماس تصویری پذیرش۲۴' : 'تماس صوتی پذیرش۲۴'}</div>
          <h1 style={{ margin: '14px 0 8px', fontSize: 32, fontWeight: 800 }}>{name}</h1>
          <div role="status" aria-live="polite" style={{ opacity: 0.75, fontSize: 17 }}>
            {STATUS[st] || ''}
          </div>
        </div>

        <div style={{ position: 'relative', marginTop: 56, width: 170, height: 170 }}>
          {ringing &&
            [0, 1, 2].map(i => (
              <span
                key={i}
                style={{
                  position: 'absolute',
                  inset: 0,
                  borderRadius: '50%',
                  border: '2px solid rgba(255,255,255,.5)',
                  animation: `ringing-pulse 2.4s ease-out ${i * 0.8}s infinite`,
                }}
              />
            ))}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              borderRadius: '50%',
              background: '#fff',
              color: '#3b5bdb',
              overflow: 'hidden',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 64,
              fontWeight: 800,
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
          <div style={{ width: '100%', padding: '0 28px', boxSizing: 'border-box' }}>
            <div dir="ltr" style={{ display: 'flex', justifyContent: 'space-around', alignItems: 'flex-end' }}>
              <DragButton
                color="#2fb344"
                label="پاسخ"
                disabled={chosen !== null && chosen !== 'answer'}
                onDone={() => {
                  setChosen('answer');
                  send('answer');
                }}
              >
                <PhoneIcon video={video} />
              </DragButton>
              <DragButton
                color="#e03131"
                label="رد تماس"
                disabled={chosen !== null && chosen !== 'decline'}
                onDone={() => {
                  setChosen('decline');
                  send('decline');
                }}
              >
                <PhoneIcon hangup />
              </DragButton>
            </div>
            <p style={{ textAlign: 'center', opacity: 0.6, fontSize: 13, margin: '22px 0 0' }}>
              {video ? 'با پاسخ دادن، ضبط تصویر و صدای این تماس را می‌پذیرید.' : 'با پاسخ دادن، ضبط این تماس را می‌پذیرید.'}
            </p>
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
              background: '#e03131',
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
