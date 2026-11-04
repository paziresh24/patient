/**
 * صفحه‌ی زنگ تماس ورودی داخل WebView اپ اندروید (آدرس: /_/calls/ringing).
 * اپ بالای صفحه‌ی قفل این آدرس را باز می‌کند و با پل P24Call حرف می‌زند:
 *   - اپ وضعیت را می‌فرستد: { state, caller:{name,avatar}, video, title }
 *   - ما دکمه‌ها را می‌فرستیم: answer | decline | hangup | close
 * ورود لازم نیست و هیچ درخواستی به بک‌اند نمی‌رود. عمداً مستقل از چیدمان پیام‌رسان است تا فوری باز شود.
 * پاسخ و رد تماس مثل گوشی با کشیدن (درگ) انجام می‌شود، نه لمس ساده.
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
const HANDLE = 76; // px
const THRESHOLD = 0.62; // نسبتی از مسیر که رها کردن آن را تأیید می‌کند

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

/** دستگیره‌ای که تا آن سر مسیر کشیده می‌شود. side: کدام سر مسیر است؛ کشیدن به سمت مخالف است. */
function SlideHandle({
  side,
  color,
  label,
  trackWidth,
  disabled,
  onDone,
  children,
}: {
  side: 'left' | 'right';
  color: string;
  label: string;
  trackWidth: number;
  disabled: boolean;
  onDone: () => void;
  children: React.ReactNode;
}) {
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const start = useRef<number | null>(null);
  const done = useRef(false);
  const max = Math.max(1, trackWidth - HANDLE);
  const sign = side === 'left' ? 1 : -1;

  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (disabled || done.current) return;
    start.current = e.clientX;
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (start.current == null) return;
    const raw = (e.clientX - start.current) * sign;
    setDx(Math.min(max, Math.max(0, raw)));
  };
  const up = () => {
    if (start.current == null) return;
    start.current = null;
    setDragging(false);
    if (dx >= max * THRESHOLD && !done.current) {
      done.current = true;
      setDx(max);
      onDone();
    } else {
      setDx(0);
    }
  };

  return (
    <div
      role="button"
      aria-label={label}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      style={{
        position: 'absolute',
        top: 0,
        [side]: 0,
        width: HANDLE,
        height: HANDLE,
        borderRadius: '50%',
        background: color,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        touchAction: 'none',
        transform: `translateX(${dx * sign}px)`,
        transition: dragging ? 'none' : 'transform .2s ease',
        boxShadow: '0 6px 18px rgba(0,0,0,.35)',
        zIndex: 2,
      }}
    >
      {children}
    </div>
  );
}

export default function RingingPage() {
  const [call, setCall] = useState<CallState>({ state: 'incoming', video: false, caller: {} });
  const [trackWidth, setTrackWidth] = useState(300);
  const trackRef = useRef<HTMLDivElement>(null);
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

  useEffect(() => {
    const measure = () => setTrackWidth(trackRef.current?.offsetWidth || 300);
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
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
        @keyframes ringing-nudge {
          0%,
          100% {
            opacity: 0.35;
          }
          50% {
            opacity: 0.9;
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
            {/* مسیر کشیدن: سبز از چپ به راست = پاسخ، قرمز از راست به چپ = رد */}
            <div
              ref={trackRef}
              dir="ltr"
              style={{
                position: 'relative',
                height: HANDLE,
                borderRadius: HANDLE,
                background: 'rgba(255,255,255,.12)',
                border: '1px solid rgba(255,255,255,.18)',
              }}
            >
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 10,
                  fontSize: 15,
                  opacity: 0.75,
                  animation: 'ringing-nudge 2s ease-in-out infinite',
                  pointerEvents: 'none',
                }}
              >
                <span>‹‹</span>
                <span>برای پاسخ یا رد، بکشید</span>
                <span>››</span>
              </div>
              <SlideHandle
                side="left"
                color="#2fb344"
                label="پاسخ"
                trackWidth={trackWidth}
                disabled={st === 'declined'}
                onDone={() => send('answer')}
              >
                <PhoneIcon video={video} />
              </SlideHandle>
              <SlideHandle
                side="right"
                color="#e03131"
                label="رد تماس"
                trackWidth={trackWidth}
                disabled={st === 'declined'}
                onDone={() => send('decline')}
              >
                <PhoneIcon hangup />
              </SlideHandle>
            </div>
            <div dir="ltr" style={{ display: 'flex', justifyContent: 'space-between', margin: '10px 12px 0', fontSize: 14, opacity: 0.85 }}>
              <span>پاسخ</span>
              <span>رد تماس</span>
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
