/**
 * تماس روی صفحه‌ی قفل، داخل WebView اپ اندروید (آدرس: /_/calls/lock?call=ID#g=GRANT).
 * Chrome روی صفحه‌ی قفل نمی‌آید، پس اپ وقتی گوشی قفل است این صفحه را در صفحه‌ی خودش باز می‌کند.
 * اینجا ورود نیست: هر درخواست با «مجوز همین تماس» (X-Call-Grant) می‌رود که سرور فقط برای همین یک تماس می‌پذیرد.
 * پل P24Call: hangup (پایان تماس در گوشی)، close (بستن صفحه)، route (بلندگو / گوشی).
 * عمداً مستقل از پیام‌رسان است تا فوری باز شود و چیزی جز همین تماس اجرا نشود.
 */
import Head from 'next/head';
import { useEffect, useRef, useState } from 'react';
import { getApiUrl } from '@/modules/hami/app/api/client';
import { callRoomOptions } from '@/modules/hami/app/voiceCall/callRoom';
import { clock, endCall, joinInfo, readLockParams } from '@/modules/hami/app/voiceCall/lockCall';
import { VOICE_AUDIO_CONSTRAINTS } from '@/modules/hami/app/voiceCall/media';

type Bridge = { postMessage: (m: string) => void; onmessage: ((e: { data: string }) => void) | null };
type Status = 'connecting' | 'active' | 'ended' | 'failed';

const PEER_GONE_MS = 20000;
const CLOSE_AFTER_MS = 2000;
const api = { url: getApiUrl, fetch: (u: string, i: RequestInit) => fetch(u, i) };

const TEXT: Record<Status, string> = {
  connecting: 'در حال اتصال…',
  active: '',
  ended: 'تماس پایان یافت',
  failed: 'این تماس دیگر در دسترس نیست',
};

function RoundButton({ label, on, danger, onClick, children }: { label: string; on?: boolean; danger?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, width: 96 }}>
      <button
        type="button"
        aria-label={label}
        aria-pressed={on}
        onClick={onClick}
        style={{
          width: 72,
          height: 72,
          borderRadius: '50%',
          border: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: danger ? '#e5383b' : on ? '#fff' : 'rgba(255,255,255,.16)',
          color: danger ? '#fff' : on ? '#13204a' : '#fff',
          cursor: 'pointer',
        }}
      >
        {children}
      </button>
      <span style={{ fontSize: 14, opacity: 0.9 }}>{label}</span>
    </div>
  );
}

const icon = { width: 28, height: 28, fill: 'none', stroke: 'currentColor', strokeWidth: 1.9, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

export default function LockCallPage() {
  const [status, setStatus] = useState<Status>('connecting');
  const [name, setName] = useState('');
  const [muted, setMuted] = useState(false);
  const [speaker, setSpeaker] = useState(false);
  const [startedAt, setStartedAt] = useState(0);
  const [now, setNow] = useState(0);
  const bridgeRef = useRef<Bridge | undefined>(undefined);
  const roomRef = useRef<any>(null);
  const callRef = useRef<{ callId: number; grant: string } | null>(null);
  const overRef = useRef(false);
  const goneRef = useRef(0);

  const send = (message: Record<string, unknown>) => bridgeRef.current?.postMessage(JSON.stringify(message));

  const finish = (next: Status, tellServer: boolean) => {
    if (overRef.current) return;
    overRef.current = true;
    setStatus(next);
    window.clearTimeout(goneRef.current);
    const room = roomRef.current;
    roomRef.current = null;
    room?.disconnect().catch(() => {});
    const call = callRef.current;
    if (tellServer && call) endCall(api, call.grant, call.callId);
    send({ action: 'hangup' });
    window.setTimeout(() => send({ action: 'close' }), CLOSE_AFTER_MS);
  };

  useEffect(() => {
    const params = readLockParams(window.location.search, window.location.hash);
    // the grant stays in memory only, never in the address or the history
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    const bridge = (window as unknown as { P24Call?: Bridge }).P24Call;
    bridgeRef.current = bridge;
    if (bridge) {
      bridge.onmessage = e => {
        try {
          const s = JSON.parse(e.data);
          const who = s?.caller?.name || s?.title;
          if (who) setName(who);
        } catch {
          // ignore
        }
      };
      bridge.postMessage(JSON.stringify({ action: 'getState' }));
    }
    if (!params) {
      finish('failed', false);
      return undefined;
    }
    callRef.current = params;
    let cancelled = false;
    (async () => {
      try {
        const { Room, RoomEvent, Track } = await import('livekit-client');
        const device = `lock-${Math.random().toString(36).slice(2, 10)}`;
        const info = await joinInfo(api, params.grant, params.callId, device);
        if (cancelled || overRef.current) return;
        const room = new Room(callRoomOptions(VOICE_AUDIO_CONSTRAINTS));
        roomRef.current = room;
        room
          .on(RoomEvent.TrackSubscribed, (track: any) => {
            if (track.kind !== Track.Kind.Audio) return;
            const el = track.attach();
            el.style.display = 'none';
            document.body.appendChild(el);
          })
          .on(RoomEvent.ParticipantConnected, () => window.clearTimeout(goneRef.current))
          .on(RoomEvent.ParticipantDisconnected, () => {
            if (room.remoteParticipants.size > 0) return;
            window.clearTimeout(goneRef.current);
            goneRef.current = window.setTimeout(() => {
              if (roomRef.current === room && room.remoteParticipants.size === 0) finish('ended', true);
            }, PEER_GONE_MS);
          })
          .on(RoomEvent.Disconnected, () => {
            if (roomRef.current === room) finish('ended', false);
          });
        await room.connect(info.url, info.token);
        await room.localParticipant.setMicrophoneEnabled(true, VOICE_AUDIO_CONSTRAINTS);
        if (cancelled) return;
        setStartedAt(Date.now());
        setStatus('active');
      } catch {
        if (!cancelled) finish('failed', false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (status !== 'active') return undefined;
    setNow(Date.now());
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [status]);

  const toggleMute = async () => {
    const room = roomRef.current;
    if (!room) return;
    const next = !muted;
    setMuted(next);
    await room.localParticipant.setMicrophoneEnabled(!next).catch(() => setMuted(!next));
  };
  const toggleSpeaker = () => {
    const next = !speaker;
    setSpeaker(next);
    send({ action: 'route', to: next ? 'speaker' : 'earpiece' });
  };

  const line = status === 'active' ? clock(now - startedAt) : TEXT[status];

  return (
    <>
      <Head>
        <title>تماس پذیرش۲۴</title>
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="robots" content="noindex" />
      </Head>
      <div
        dir="rtl"
        style={{
          position: 'fixed',
          inset: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '72px 24px 56px',
          color: '#fff',
          fontFamily: 'inherit',
          background: 'linear-gradient(180deg, #2f5bff 0%, #13204a 55%, #0f1b3d 100%)',
        }}
      >
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: 15, opacity: 0.85 }}>تماس صوتی پذیرش۲۴</div>
          <div style={{ marginTop: 14, fontSize: 30, fontWeight: 700 }}>{name || 'تماس پذیرش۲۴'}</div>
          <div style={{ marginTop: 12, fontSize: 17, opacity: 0.9 }} className="tabular-nums" aria-live="polite">
            {line}
          </div>
        </div>

        {status === 'connecting' || status === 'active' ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 40 }}>
            <div style={{ display: 'flex', gap: 28 }}>
              <RoundButton label={muted ? 'وصل صدا' : 'قطع صدا'} on={muted} onClick={toggleMute}>
                <svg viewBox="0 0 24 24" {...icon} aria-hidden="true">
                  <rect x="9" y="3" width="6" height="11" rx="3" />
                  <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
                  {muted && <path d="M4 4l16 16" />}
                </svg>
              </RoundButton>
              <RoundButton label="بلندگو" on={speaker} onClick={toggleSpeaker}>
                <svg viewBox="0 0 24 24" {...icon} aria-hidden="true">
                  <path d="M4 10v4h4l5 4V6L8 10H4z" />
                  <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" />
                </svg>
              </RoundButton>
            </div>
            <RoundButton label="پایان" danger onClick={() => finish('ended', true)}>
              <svg viewBox="0 0 24 24" {...icon} aria-hidden="true" style={{ transform: 'rotate(135deg)' }}>
                <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" />
              </svg>
            </RoundButton>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => send({ action: 'close' })}
            style={{ color: '#fff', background: 'rgba(255,255,255,.14)', border: 0, borderRadius: 14, padding: '14px 36px', fontSize: 16 }}
          >
            بستن
          </button>
        )}
      </div>
    </>
  );
}
