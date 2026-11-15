/**
 * تماس روی صفحه‌ی قفل، داخل WebView اپ اندروید (آدرس: /_/calls/lock?call=ID).
 * Chrome روی صفحه‌ی قفل نمی‌آید، پس اپ وقتی گوشی قفل است این صفحه را در صفحه‌ی خودش باز می‌کند.
 * اینجا ورود نیست: اپ «مجوز همین تماس» را از راه پل می‌دهد (نه در آدرس) و هر درخواست با X-Call-Grant می‌رود
 * که سرور فقط برای همین یک تماس و چند دقیقه می‌پذیرد.
 * پل P24Call: hangup (پایان تماس در گوشی)، close (بستن صفحه)، route (بلندگو / گوشی).
 * عمداً مستقل از پیام‌رسان است تا فوری باز شود و چیزی جز همین تماس اجرا نشود.
 */
import Head from 'next/head';
import { useEffect, useRef, useState } from 'react';
import { getApiUrl } from '@/modules/hami/app/api/client';
import { callRoomOptions } from '@/modules/hami/app/voiceCall/callRoom';
import { clock, deviceId, endCall, grantFrom, isOver, joinInfo, readCallId } from '@/modules/hami/app/voiceCall/lockCall';
import { VOICE_AUDIO_CONSTRAINTS } from '@/modules/hami/app/voiceCall/media';
import CallScreenShell, { vcBtn } from '@/modules/hami/app/voiceCall/CallScreenShell';
import { RoundButton } from '@/modules/hami/app/voiceCall/CallControls';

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

  const join = async (params: { callId: number; grant: string }) => {
    try {
      const { Room, RoomEvent, Track } = await import('livekit-client');
      const info = await joinInfo(api, params.grant, params.callId, deviceId());
      if (overRef.current) return;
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
      if (overRef.current) {
        room.disconnect().catch(() => {});
        return;
      }
      await room.localParticipant.setMicrophoneEnabled(true, VOICE_AUDIO_CONSTRAINTS);
      if (overRef.current) return;
      setStartedAt(Date.now());
      setStatus('active');
    } catch {
      finish('failed', false);
    }
  };

  useEffect(() => {
    const callId = readCallId(window.location.search);
    const bridge = (window as unknown as { P24Call?: Bridge }).P24Call;
    bridgeRef.current = bridge;
    if (!callId || !bridge) {
      finish('failed', false);
      return undefined;
    }
    const onState = (s: any) => {
      const who = s?.caller?.name || s?.title;
      if (who) setName(who);
      // hung up on the phone itself (notification, headset, Bluetooth): leave the room, the microphone goes off
      if (isOver(s)) {
        finish('ended', true);
        return;
      }
      const grant = grantFrom(s);
      if (grant && !callRef.current) {
        callRef.current = { callId, grant };
        join(callRef.current);
      }
    };
    const onEvent = (e: Event) => onState((e as CustomEvent).detail);
    window.addEventListener('p24callstate', onEvent);
    bridge.onmessage = e => {
      try {
        onState(JSON.parse(e.data));
      } catch {
        // ignore
      }
    };
    bridge.postMessage(JSON.stringify({ action: 'getState' }));
    // the app answers at once; no grant means this page can't join
    const noGrant = window.setTimeout(() => {
      if (!callRef.current) finish('failed', false);
    }, 5000);
    return () => {
      window.clearTimeout(noGrant);
      window.removeEventListener('p24callstate', onEvent);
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
      <div dir="rtl">
        <CallScreenShell
          label="تماس صوتی"
          kind="تماس صوتی پذیرش۲۴"
          showKind={status !== 'active'}
          name={name || 'تماس پذیرش۲۴'}
          status={line}
          photo=""
          pulse={status === 'connecting'}
        >
          {status === 'connecting' || status === 'active' ? (
            <div dir="ltr" className="flex w-full max-w-[380px] items-start justify-center gap-2">
              <RoundButton bare icon="speaker" label="بلندگو" pressed={speaker} onClick={toggleSpeaker} />
              <RoundButton bare icon={muted ? 'mic-off' : 'mic'} label={muted ? 'وصل صدا' : 'بی‌صدا'} pressed={muted} onClick={toggleMute} />
              <RoundButton bare icon="hangup" label="پایان" variant="danger" onClick={() => finish('ended', true)} />
            </div>
          ) : (
            <button type="button" className={vcBtn({ onScreen: true, className: 'mb-6 rounded-full px-9 text-base' })} onClick={() => send({ action: 'close' })}>
              بستن
            </button>
          )}
        </CallScreenShell>
      </div>
    </>
  );
}
