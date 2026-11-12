/**
 * وضعیت تماس صوتی برای کل اپ: شروع، زنگ، پاسخ، اتصال LiveKit و قطع.
 * فقط یک تماس در هر لحظه، و در هر مرورگر فقط یک زبانه وارد تماس می‌شود (tabSync.js).
 *
 * فازها:
 * idle → consent (رضایت) → outgoing (در حال زنگ) → connecting → active → ended
 * idle → incoming → consent → connecting → active → ended
 * elsewhere: همین تماس در زبانه‌ی دیگری است. فقط نوار کوچک و دکمه‌ی پایان
 * rejoin: تماس هنوز برقرار است ولی هیچ زبانه‌ای در آن نیست (مثلاً زبانه‌ی تماس بسته شد)
 *
 * منبع حقیقت وضعیت تماس سرور است. رویدادهای ws ممکن است نرسند (زبانه‌ی پنهان، قطع شبکه، خواب
 * لپ‌تاپ)، پس با برگشتن به صفحه یا وصل شدن دوباره‌ی ws، وضعیت از سرور خوانده می‌شود.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "../router";
import { applyPatch, callRoomOptions, chatPathAfterCall, stateForCall, speakerAfterJoin, tagMatchesCall } from "./callRoom";
import {
  acceptVoiceCall,
  endVoiceCall,
  endVoiceCallOnUnload,
  getActiveVoiceCall,
  getVoiceCall,
  getVoiceCallToken,
  invalidateTicketVoiceCalls,
  normalizeCall,
  rejectVoiceCall,
  startVoiceCall,
} from "../api/voiceCall";
import { subscribeToConnectionStatus, subscribeToVoiceCallEvents } from "../api/wsShared";
import { useCurrentUser } from "../context/CurrentUserContext";
import { showErrorToast, showWarningToast } from "../utils/notifications";
import { answerAutoCall } from "./answerFlow";
import { avatarUrlForUser, safeAvatarUrl } from "./callAvatar";
import { MicError, VOICE_AUDIO_CONSTRAINTS, cameraErrorText, micErrorText, preflightMicrophone } from "./media";
import { ringsNatively } from "./nativeRing";
import { installAudioUnlock, startRingtone, stopRingtone, unlockAudio } from "./ringtone";
import { TAB_ID, openTabSync } from "./tabSync";
import { CALL_RING_TIMEOUT_MS, VoiceCallContext, openSafeCall as openSafeCallEvent } from "./voiceCallContext";
import VoiceCallOverlay from "./VoiceCallOverlay";
import { isNewAppShell } from "@/common/utils/newAppShell";
import { toUserMessage } from "../utils/userMessage";
import { fromBrowserPath } from "../utils/hamiPaths";

const IDLE = { phase: "idle", autoAnswer: false, peerAvatar: "" };

/** تماس تصویری است؟ برای تماسِ ساخته‌شده از خودِ تماس، پیش از ساختن از انتخابِ کاربر */
function isVideoCall(s) {
  return (s?.call?.kind || s?.kind) === "video";
}
const ENDED_SCREEN_MS = 2200;
/** اگر طرف مقابل از اتاق رفت و این‌قدر برنگشت، تماس تمام است (تازه کردن صفحه یا عوض شدن شبکه کمتر طول می‌کشد) */
const PEER_GONE_MS = 25000;
/** چند بار بعد از قطع ناگهانی (خواب لپ‌تاپ، عوض شدن شبکه) دوباره وصل شویم */
const MAX_REJOIN = 2;
const FINAL = new Set(["ended", "rejected", "missed", "cancelled", "failed"]);
const LIVE_PHASES = new Set(["outgoing", "incoming", "consent", "connecting", "active", "elsewhere", "rejoin"]);
/** فازهایی که این زبانه خودش تماس را دارد */
const OWN_PHASES = new Set(["outgoing", "connecting", "active"]);

/** زمان باقی‌مانده تا پایان زنگ. اول از عدد نسبیِ سرور، چون ساعت دستگاه ممکن است غلط باشد */
function ringDelayMs(call) {
  let left = NaN;
  if (typeof call?.ringingExpiresInMs === "number") {
    left = call.ringingExpiresInMs - (Date.now() - (call.receivedAt || Date.now()));
  } else if (call?.ringingExpiresAt) {
    left = new Date(call.ringingExpiresAt).getTime() - Date.now();
  }
  if (Number.isNaN(left)) return CALL_RING_TIMEOUT_MS;
  return Math.max(1000, Math.min(left, CALL_RING_TIMEOUT_MS * 2));
}

function sameId(a, b) {
  return a != null && b != null && String(a) === String(b);
}

function sleep(ms) {
  return new Promise((r) => window.setTimeout(r, ms));
}

function roleName(role) {
  return role === "doctor" ? "پزشک" : role === "patient" ? "بیمار" : "";
}

/** وضعیتِ نمایشیِ یک تماس از دید کاربرِ فعلی */
function viewFor(call, me) {
  const out = sameId(call.callerUserId, me);
  const peerRoleKey = out ? (call.callerRole === "doctor" ? "patient" : "doctor") : call.callerRole;
  return {
    call,
    ticketId: call.ticketId,
    direction: out ? "out" : "in",
    peerName: (out ? call.calleeName : call.callerName) || "",
    peerAvatar: avatarUrlForUser(out ? call.calleeUserId : call.callerUserId),
    peerRole: roleName(peerRoleKey),
    viewerIsPatient: out ? call.callerRole === "patient" : call.callerRole === "doctor",
  };
}

function outcomeText(call, direction) {
  switch (call?.status) {
    case "rejected":
      return "تماس رد شد";
    case "missed":
      return direction === "out" ? "جواب نداد" : "تماس بی‌پاسخ ماند";
    case "cancelled":
      return direction === "out" ? "تماس لغو شد" : "تماس بی‌پاسخ ماند";
    case "failed":
      return "تماس برقرار نشد";
    default:
      return "تماس تمام شد";
  }
}

const NATIVE_TAG_KEY = "p24call";

// رفتن به p24push:// صفحه را ترک نمی‌کند، ولی مرورگر beforeunload را می‌زند؛ آن لحظه نباید «ترک صفحه؟» نشان داده شود
let leavingForApp = false;

/** تماسی که این زبانه الان دارد؛ تگ اپ فقط برای همان تماس معتبر است */
let activeCallId = null;

// اپ اندروید تگ تماس را در آدرس اتاق می‌گذارد (p24call). بعد از ناوبری از آدرس می‌افتد، پس نگه‌اش می‌داریم.
// تگ مال یک تماس است (call:hami-<id>): تگ مانده از تماس قبلی نباید تماس بعدی را به اپ بفرستد
function nativeCallTag() {
  try {
    const fromUrl = new URLSearchParams(window.location.search).get(NATIVE_TAG_KEY);
    if (fromUrl) window.sessionStorage.setItem(NATIVE_TAG_KEY, fromUrl);
    const tag = fromUrl || window.sessionStorage.getItem(NATIVE_TAG_KEY);
    if (tag && !tagMatchesCall(tag, activeCallId)) {
      window.sessionStorage.removeItem(NATIVE_TAG_KEY);
      return null;
    }
    return tag;
  } catch {
    return null;
  }
}

/** پایان تماس را به اپ اندروید می‌گوید تا اعلان و دکمه‌ی قطع بسته شود */
function hangUpNativeCall() {
  const tag = nativeCallTag();
  if (!tag) return;
  try {
    window.sessionStorage.removeItem(NATIVE_TAG_KEY);
    leavingForApp = true;
    window.setTimeout(() => { leavingForApp = false; }, 3000);
    window.location.href = `p24push://call/hangup?tag=${encodeURIComponent(tag)}`;
  } catch {
    /* خارج از اپ اثری ندارد */
  }
}

/** مسیر صدا (بلندگو / گوشی / بلوتوث) را از اپ اندروید می‌خواهد؛ مرورگر در اندروید این را خودش نمی‌تواند */
function routeNativeAudio(to) {
  const tag = nativeCallTag();
  if (!tag) return false;
  try {
    leavingForApp = true;
    window.setTimeout(() => { leavingForApp = false; }, 3000);
    window.location.href = `p24push://call/route?tag=${encodeURIComponent(tag)}&to=${encodeURIComponent(to)}`;
    return true;
  } catch {
    return false;
  }
}


/**
 * تماس‌گیرنده اعلان زنگ نمی‌گیرد و تگ p24call ندارد؛ پس بلندگو/مسیر صدا/قطع از اپ برایش کار نمی‌کرد.
 * حالا سرور بعد از پاسخ، اعلان «در حال تماس» را برای او هم می‌فرستد و اپ تماس نیتیو را می‌سازد؛
 * تگ آن اعلان همین است (باید با nativeCallTagFor در hami-backend یکی بماند).
 */
function adoptNativeTagForCaller(callId) {
  if (callId == null || nativeCallTag()) return false;
  try {
    if (!isNewAppShell()) return false;
    window.sessionStorage.setItem(NATIVE_TAG_KEY, `call:hami-${Number(callId)}`);
    return true;
  } catch {
    return false;
  }
}

/** اعلانِ «در حال تماس» را وقتی تماس دیگر زنگ نمی‌زند می‌بندد */
function closeCallNotification(callId) {
  if (callId == null || typeof navigator === "undefined" || !navigator.serviceWorker?.getRegistration) return;
  navigator.serviceWorker
    .getRegistration()
    .then((reg) => reg?.getNotifications?.({ tag: `voice-call-${callId}` }))
    .then((list) => (list || []).forEach((n) => n.close()))
    .catch(() => {});
}

export default function VoiceCallProvider({ children }) {
  const { remoteId } = useCurrentUser() || {};
  const location = useLocation();
  const navigate = useNavigate();
  const remoteIdRef = useRef(remoteId);
  useEffect(() => {
    remoteIdRef.current = remoteId;
  }, [remoteId]);
  useEffect(() => {
    nativeCallTag();
  }, [location.search]);
  const [state, setState] = useState(IDLE);
  const stateRef = useRef(state);
  const roomRef = useRef(null);
  const audioHostRef = useRef(null);
  const ringTimerRef = useRef(null);
  const endTimerRef = useRef(null);
  const peerGoneTimerRef = useRef(null);
  /** شناسه‌ی تماسی که همین صفحه دارد جوابش را می‌دهد */
  const answeringRef = useRef(null);
  /** شناسه‌ی تماسی که الان در حال وصل شدن به اتاق است (جلوی دوبار وصل شدن را می‌گیرد) */
  const connectingRef = useRef(null);
  const rejoinCountRef = useRef(0);
  /** تماس‌هایی که زبانه‌ی دیگری دارد: callId → { tab, at } */
  const claimsRef = useRef(new Map());
  /** تماسی که همین زبانه دارد: { callId, at } */
  const myClaimRef = useRef(null);
  const syncRef = useRef({ post: () => {}, close: () => {} });
  const connectRoomRef = useRef(null);
  /** جواب از اپ (?answer=1): رضایت روی صفحه‌ی زنگ داده شده، پس بدون مرحله‌های «تماس ورودی» و «رضایت» جواب بده */
  const autoAnswerRef = useRef(null);

  const update = useCallback((patch) => {
    setState((prev) => {
      const next = applyPatch(prev, patch, IDLE);
      stateRef.current = next;
      activeCallId = next?.call?.id ?? null;
      return next;
    });
  }, []);

  const clearRingTimer = () => {
    if (ringTimerRef.current) {
      window.clearTimeout(ringTimerRef.current);
      ringTimerRef.current = null;
    }
  };

  const clearPeerGone = () => {
    if (peerGoneTimerRef.current) {
      window.clearTimeout(peerGoneTimerRef.current);
      peerGoneTimerRef.current = null;
    }
  };

  /* ---------- زبانه‌ها ---------- */

  const claim = useCallback((s) => {
    const callId = s?.call?.id;
    if (callId == null) return;
    if (!sameId(myClaimRef.current?.callId, callId)) myClaimRef.current = { callId, at: Date.now() };
    syncRef.current.post({
      t: "claim",
      callId,
      at: myClaimRef.current.at,
      info: {
        ticketId: s.ticketId ?? s.call.ticketId ?? null,
        peerName: s.peerName || "",
        peerRole: s.peerRole || "",
        direction: s.direction || null,
        viewerIsPatient: !!s.viewerIsPatient,
      },
    });
  }, []);

  const release = useCallback(() => {
    const mine = myClaimRef.current;
    myClaimRef.current = null;
    if (mine) syncRef.current.post({ t: "release", callId: mine.callId });
  }, []);

  /* ---------- اتاق ---------- */

  const disconnectRoom = useCallback(() => {
    const room = roomRef.current;
    roomRef.current = null;
    connectingRef.current = null;
    clearPeerGone();
    if (room) {
      try {
        room.removeAllListeners();
        // تراک‌های میکروفون هم بسته می‌شوند، پس چراغ میکروفون روشن نمی‌ماند
        room.disconnect(true);
      } catch {
        // ignore
      }
    }
    if (audioHostRef.current) audioHostRef.current.innerHTML = "";
    update({ localVideo: null, remoteVideo: null, camOn: false });
  }, [update]);

  /** پایان محلی: صفحه‌ی کوتاه پایان و بعد بسته شدن */
  const finish = useCallback(
    (message) => {
      stopRingtone();
      clearRingTimer();
      disconnectRoom();
      release();
      if (endTimerRef.current) window.clearTimeout(endTimerRef.current);
      const cur = stateRef.current;
      answeringRef.current = null;
      rejoinCountRef.current = 0;
      if (cur.call?.id != null) closeCallNotification(cur.call.id);
      // only the tab that has the call itself tells the app (a tab showing «in another tab» must not open the app link)
      if (cur.phase !== "idle" && cur.phase !== "elsewhere") hangUpNativeCall();
      if (cur.phase === "idle") return;
      invalidateTicketVoiceCalls(cur.ticketId);
      if (cur.phase === "elsewhere" || cur.phase === "rejoin") {
        // تماس در این زبانه نبود. صفحه‌ی پایان لازم نیست
        update(IDLE);
        return;
      }
      update({ phase: "ended", endMessage: message || "تماس تمام شد", reconnecting: false, peerAway: false });
      endTimerRef.current = window.setTimeout(() => {
        endTimerRef.current = null;
        // فقط صفحه‌ی پایان را ببند. اگر در این فاصله تماس تازه‌ای شروع شده، دست نزن
        if (stateRef.current.phase === "ended") update(IDLE);
      }, ENDED_SCREEN_MS);
    },
    [disconnectRoom, release, update]
  );

  /** میکروفون یا بلندگوی فعلی جدا شد (هدست، بلوتوث): برگرد به پیش‌فرض دستگاه */
  const handleDevicesChanged = useCallback(
    async (room, Room) => {
      if (roomRef.current !== room) return;
      try {
        const mics = await Room.getLocalDevices("audioinput", false);
        if (!mics.length) {
          showErrorToast("میکروفون جدا شد. یک میکروفون وصل کنید.");
        } else {
          const active = room.getActiveDevice("audioinput");
          if (active && active !== "default" && !mics.some((d) => d.deviceId === active)) {
            const target = (mics.find((d) => d.deviceId === "default") || mics[0]).deviceId;
            await room.switchActiveDevice("audioinput", target);
          }
        }
        const outs = await Room.getLocalDevices("audiooutput", false);
        const activeOut = room.getActiveDevice("audiooutput");
        if (activeOut && activeOut !== "default" && outs.length && !outs.some((d) => d.deviceId === activeOut)) {
          await room.switchActiveDevice("audiooutput", (outs.find((d) => d.deviceId === "default") || outs[0]).deviceId);
          update({ speaker: false });
        }
        update({
          outputs: outs.map((d) => d.deviceId),
          speakerSupported:
            !!nativeCallTag() ||
            (typeof HTMLMediaElement !== "undefined" && "setSinkId" in HTMLMediaElement.prototype && outs.length > 1),
        });
      } catch {
        // ignore
      }
    },
    [update]
  );

  /** قطع ناگهانی اتاق (نه با دکمه‌ی پایان): اگر تماس هنوز برقرار است، دوباره وصل شو */
  const recoverFromDisconnect = useCallback(
    async (callId) => {
      let call = null;
      try {
        call = await getVoiceCall(callId);
      } catch {
        call = null;
      }
      if (!sameId(stateRef.current.call?.id, callId) || !OWN_PHASES.has(stateRef.current.phase)) return;
      if (call?.status === "accepted" && rejoinCountRef.current < MAX_REJOIN) {
        rejoinCountRef.current += 1;
        update({ phase: "connecting", reconnecting: true });
        connectRoomRef.current?.(callId);
        return;
      }
      if (call && FINAL.has(call.status)) {
        finish(outcomeText(call, stateRef.current.direction));
        return;
      }
      endVoiceCall(callId).catch(() => {});
      finish("ارتباط قطع شد");
    },
    [finish, update]
  );

  const connectRoom = useCallback(
    async (callId) => {
      // تماسی که همین الان تمام شده دوباره وصل نمی‌شود
      const before = stateRef.current;
      if (!sameId(before.call?.id, callId) || !["outgoing", "consent", "incoming", "connecting", "active"].includes(before.phase)) {
        return;
      }
      // یک اتاق برای هر تماس. وصل شدنِ دوباره با همان زبانه، اتصال قبلی را بیرون می‌انداخت
      if (sameId(connectingRef.current, callId) || roomRef.current) return;
      connectingRef.current = callId;
      claim(before);
      update({ phase: "connecting" });
      let room = null;
      const stale = () => roomRef.current !== room || !sameId(stateRef.current.call?.id, callId);
      try {
        const [{ url, token }, lk] = await Promise.all([
          getVoiceCallToken(callId, TAB_ID),
          import("livekit-client"),
        ]);
        if (!sameId(stateRef.current.call?.id, callId) || stateRef.current.phase !== "connecting") {
          connectingRef.current = null;
          return;
        }
        const { Room, RoomEvent, Track, ConnectionQuality, DisconnectReason } = lk;
        room = new Room(callRoomOptions(VOICE_AUDIO_CONSTRAINTS));
        roomRef.current = room;

        const qualityName = (q) =>
          q === ConnectionQuality.Excellent
            ? "excellent"
            : q === ConnectionQuality.Good
              ? "good"
              : q === ConnectionQuality.Poor
                ? "poor"
                : q === ConnectionQuality.Lost
                  ? "lost"
                  : "unknown";

        const peerLeft = () => {
          if (roomRef.current !== room || room.remoteParticipants.size > 0) return;
          update({ peerAway: true });
          clearPeerGone();
          peerGoneTimerRef.current = window.setTimeout(() => {
            peerGoneTimerRef.current = null;
            if (roomRef.current !== room || room.remoteParticipants.size > 0) return;
            endVoiceCall(callId).catch(() => {});
            finish("طرف مقابل تماس را قطع کرد");
          }, PEER_GONE_MS);
        };

        room
          .on(RoomEvent.TrackSubscribed, (track) => {
            if (track.kind === Track.Kind.Audio && audioHostRef.current) {
              const el = track.attach();
              el.dataset.voiceCall = "remote";
              el.setAttribute("playsinline", "");
              audioHostRef.current.appendChild(el);
            } else if (track.kind === Track.Kind.Video) {
              update({ remoteVideo: track, remoteCamOff: !!track.isMuted });
            }
          })
          .on(RoomEvent.TrackUnsubscribed, (track) => {
            track.detach().forEach((el) => el.remove());
            if (track.kind === Track.Kind.Video) update({ remoteVideo: null });
          })
          // دوربینِ طرف مقابل خاموش و روشن شد
          .on(RoomEvent.TrackMuted, (pub, participant) => {
            if (!participant?.isLocal && pub?.kind === Track.Kind.Video) update({ remoteCamOff: true });
          })
          .on(RoomEvent.TrackUnmuted, (pub, participant) => {
            if (!participant?.isLocal && pub?.kind === Track.Kind.Video) update({ remoteCamOff: false });
          })
          .on(RoomEvent.Reconnecting, () => update({ reconnecting: true }))
          .on(RoomEvent.Reconnected, () => update({ reconnecting: false }))
          .on(RoomEvent.ConnectionQualityChanged, (quality, participant) => {
            if (participant?.isLocal) update({ quality: qualityName(quality) });
          })
          .on(RoomEvent.ParticipantConnected, () => {
            clearPeerGone();
            update({ peerAway: false });
          })
          // رفتنِ طرف مقابل یعنی پایان نیست: شاید صفحه را تازه کرده یا شبکه‌اش عوض شده.
          // پایانِ واقعی را سرور با رویداد ended خبر می‌دهد
          .on(RoomEvent.ParticipantDisconnected, peerLeft)
          .on(RoomEvent.Disconnected, (reason) => {
            if (roomRef.current !== room) return;
            roomRef.current = null;
            connectingRef.current = null;
            clearPeerGone();
            if (audioHostRef.current) audioHostRef.current.innerHTML = "";
            if (reason === DisconnectReason?.DUPLICATE_IDENTITY) {
              // نسخه‌ی دیگری از همین زبانه جایش را گرفت
              update({ phase: "elsewhere", minimized: true });
              return;
            }
            // قطع ناگهانی (خواب لپ‌تاپ، عوض شدن شبکه، حذف اتاق): از سرور بپرس و اگر لازم بود دوباره وصل شو
            recoverFromDisconnect(callId);
          })
          .on(RoomEvent.MediaDevicesChanged, () => handleDevicesChanged(room, Room))
          .on(RoomEvent.MediaDevicesError, (e) => showErrorToast(micErrorText(e)))
          .on(RoomEvent.AudioPlaybackStatusChanged, () => {
            update({ audioBlocked: !room.canPlaybackAudio });
          });

        await room.connect(url, token);
        if (stale()) {
          room.disconnect(true);
          return;
        }
        try {
          await room.localParticipant.setMicrophoneEnabled(true, VOICE_AUDIO_CONSTRAINTS);
        } catch (e) {
          throw new MicError(e?.name || "unknown", micErrorText(e));
        }
        if (stale()) {
          room.disconnect(true);
          return;
        }
        room.startAudio().catch(() => {});

        // تماس تصویری: دوربین روشن می‌شود. اگر نشد، تماس با صدا ادامه دارد
        let localVideo = null;
        let canFlip = false;
        if (isVideoCall(stateRef.current)) {
          try {
            await room.localParticipant.setCameraEnabled(true, { facingMode: "user" });
            localVideo = room.localParticipant.getTrackPublication(Track.Source.Camera)?.videoTrack || null;
            canFlip = (await Room.getLocalDevices("videoinput", false).catch(() => [])).length > 1;
          } catch (e) {
            showWarningToast(cameraErrorText(e));
          }
          if (stale()) {
            room.disconnect(true);
            return;
          }
        }

        let speakerSupported = false;
        let outputs = [];
        try {
          const outs = await Room.getLocalDevices("audiooutput", false);
          outputs = outs.map((d) => d.deviceId);
          speakerSupported =
            !!nativeCallTag() ||
            (typeof HTMLMediaElement !== "undefined" && "setSinkId" in HTMLMediaElement.prototype && outs.length > 1);
        } catch {
          // ignore
        }

        connectingRef.current = null;
        update((prev) => ({
          ...prev,
          phase: "active",
          // بعد از وصل شدن دوباره، زمان تماس از نو شروع نمی‌شود
          startedAt:
            prev.startedAt ||
            (prev.call?.answered_at ? new Date(prev.call.answered_at).getTime() : null) ||
            Date.now(),
          muted: false,
          camOn: !!localVideo,
          localVideo,
          facing: "user",
          canFlip,
          speaker: speakerAfterJoin(prev.speaker, !!nativeCallTag()),
          speakerSupported,
          outputs,
          quality: "good",
          reconnecting: false,
          peerAway: false,
          audioBlocked: !room.canPlaybackAudio,
        }));
        if (room.remoteParticipants.size === 0) peerLeft();
      } catch (err) {
        connectingRef.current = null;
        if (room && roomRef.current === room) disconnectRoom();
        if (!sameId(stateRef.current.call?.id, callId)) return;
        endVoiceCall(callId).catch(() => {});
        showErrorToast(toUserMessage(err?.message, "اتصال تماس انجام نشد."));
        finish("تماس وصل نشد");
      }
    },
    [claim, disconnectRoom, finish, handleDevicesChanged, recoverFromDisconnect, update]
  );
  connectRoomRef.current = connectRoom;

  /* ---------- زنگ ---------- */

  const showIncoming = useCallback(
    (call) => {
      if (endTimerRef.current) window.clearTimeout(endTimerRef.current);
      const delay = ringDelayMs(call);
      update(() => ({
        ...IDLE,
        phase: "incoming",
        ...viewFor(call, remoteIdRef.current),
        direction: "in",
        minimized: false,
        expiresAt: Date.now() + delay,
      }));
      // اپ اندروید خودش زنگ می‌زند؛ صفحه روی اندروید صدا نمی‌دهد تا دو زنگ قاطی نشود
      if (!ringsNatively(call)) startRingtone("incoming", delay);
      clearRingTimer();
      ringTimerRef.current = window.setTimeout(() => {
        if (stateRef.current.phase === "incoming" || stateRef.current.phase === "consent") {
          finish("تماس بی‌پاسخ ماند");
        }
      }, delay);
    },
    [finish, update]
  );

  /** زنگِ تماسِ خروجی؛ وقتی تمام شد، اول از سرور می‌پرسد (شاید جواب داده شده و خبرش نرسیده) */
  const ringOutgoing = useCallback(
    (call) => {
      const delay = ringDelayMs(call);
      startRingtone("outgoing", delay);
      clearRingTimer();
      ringTimerRef.current = window.setTimeout(async () => {
        if (stateRef.current.phase !== "outgoing") return;
        let fresh = null;
        try {
          fresh = await getVoiceCall(call.id);
        } catch {
          fresh = null;
        }
        if (stateRef.current.phase !== "outgoing" || !sameId(stateRef.current.call?.id, call.id)) return;
        if (fresh?.status === "accepted") {
          stopRingtone();
          connectRoomRef.current?.(call.id);
          return;
        }
        endVoiceCall(call.id).catch(() => {});
        finish("جواب نداد");
      }, delay);
    },
    [finish]
  );

  /* ---------- وضعیت از سرور ---------- */

  /** هر خبر از سرور (ws، پرسیدن دوباره، لینک اعلان) از همین‌جا اعمال می‌شود. تکرار بی‌خطر است */
  const applyServerCall = useCallback(
    (call) => {
      if (!call) return;
      const cur = stateRef.current;
      const isCurrent = sameId(cur.call?.id, call.id);

      if (FINAL.has(call.status)) {
        claimsRef.current.delete(String(call.id));
        closeCallNotification(call.id);
        invalidateTicketVoiceCalls(call.ticketId);
        if (!isCurrent || cur.phase === "ended" || cur.phase === "idle" || cur.phase === "declined") return;
        finish(outcomeText(call, cur.direction));
        return;
      }

      if (call.status === "ringing") {
        if (isCurrent) return; // تکراری
        // تماسی که خودمان گرفته‌ایم (ممکن است رویداد زودتر از پاسخ POST برسد)
        if (cur.direction === "out" && cur.phase === "outgoing" && !cur.call && sameId(cur.ticketId, call.ticketId)) return;
        if (claimsRef.current.has(String(call.id))) return;
        // تماسِ خودِ کاربر از زبانه یا دستگاه دیگر
        if (sameId(call.callerUserId, remoteIdRef.current)) return;
        // مشغول است. تماس دوم بی‌پاسخ می‌ماند و سرور خودش missed می‌کند
        if (cur.phase !== "idle" && cur.phase !== "ended") return;
        showIncoming(call);
        return;
      }

      if (call.status === "accepted") {
        if (!isCurrent) return;
        update((prev) => ({ ...prev, call: { ...prev.call, ...call } }));
        if (cur.phase === "outgoing") {
          stopRingtone();
          clearRingTimer();
          connectRoom(call.id);
        } else if (sameId(answeringRef.current, call.id)) {
          // پاسخ خودِ همین صفحه است. خبرش معمولاً زودتر از جواب درخواست می‌رسد
        } else if (cur.phase === "incoming" || cur.phase === "consent") {
          finish("روی دستگاه دیگری جواب داده شد");
        }
      }
    },
    [connectRoom, finish, showIncoming, update]
  );

  /**
   * زبانه‌ی تازه یا برگشته: آیا تماسی زنده هست که این زبانه از آن خبر ندارد؟
   * @param {{ autoRejoin?: boolean }} opts autoRejoin: بعد از تازه کردن صفحه، خودکار به تماس برگرد
   */
  const checkActive = useCallback(
    async ({ autoRejoin = false } = {}) => {
      if (stateRef.current.phase !== "idle" && stateRef.current.phase !== "ended") return;
      syncRef.current.post({ t: "who" });
      const [call] = await Promise.all([getActiveVoiceCall(), sleep(400)]);
      if (!call) return;
      if (stateRef.current.phase !== "idle" && stateRef.current.phase !== "ended") return;
      if (claimsRef.current.has(String(call.id))) return;
      const me = remoteIdRef.current;
      if (me == null) return;
      const view = viewFor(call, me);
      if (call.status === "ringing") {
        if (view.direction === "in") {
          showIncoming(call);
        } else {
          // تماسی که خودِ کاربر گرفته و هیچ زبانه‌ای صاحبش نیست (صفحه‌اش تازه شده)
          const next = { ...stateForCall(stateRef.current, call, IDLE), phase: "outgoing", ...view, minimized: false, expiresAt: Date.now() + ringDelayMs(call) };
          update(() => next);
          claim(next);
          ringOutgoing(call);
        }
        return;
      }
      if (call.status === "accepted") {
        if (autoRejoin) {
          const next = { ...stateForCall(stateRef.current, call, IDLE), phase: "connecting", ...view, minimized: false, reconnecting: true };
          update(() => next);
          connectRoom(call.id);
        } else {
          update((prev) => ({ ...stateForCall(prev, call, IDLE), phase: "rejoin", ...view, minimized: false }));
        }
      }
    },
    [claim, connectRoom, ringOutgoing, showIncoming, update]
  );

  /** وضعیتِ تماسِ فعلی را از سرور بخوان (بعد از پنهان بودن صفحه یا قطع ws) */
  const resync = useCallback(async () => {
    const cur = stateRef.current;
    if (cur.call?.id != null && LIVE_PHASES.has(cur.phase)) {
      try {
        applyServerCall(await getVoiceCall(cur.call.id));
      } catch {
        // ignore
      }
      return;
    }
    checkActive();
  }, [applyServerCall, checkActive]);

  /* ---------- رویدادهای سرور ---------- */
  useEffect(
    () =>
      subscribeToVoiceCallEvents((evt) => {
        applyServerCall(normalizeCall(evt.call));
      }),
    [applyServerCall]
  );

  /* ---------- زبانه‌ها ---------- */
  useEffect(() => {
    const sync = openTabSync((msg) => {
      const cur = stateRef.current;
      if (msg.t === "claim" && msg.callId != null) {
        claimsRef.current.set(String(msg.callId), { tab: msg.tab, at: msg.at });
        const same = sameId(cur.call?.id, msg.callId);
        if (same && (cur.phase === "incoming" || cur.phase === "consent")) {
          stopRingtone();
          clearRingTimer();
          closeCallNotification(msg.callId);
          update({ phase: "elsewhere", minimized: true });
        } else if (same && OWN_PHASES.has(cur.phase) && myClaimRef.current) {
          // هر دو زبانه تماس را برداشته‌اند: زودتر برنده است
          const mine = myClaimRef.current;
          const theyWin = msg.at < mine.at || (msg.at === mine.at && String(msg.tab) < TAB_ID);
          if (theyWin) {
            myClaimRef.current = null;
            stopRingtone();
            clearRingTimer();
            disconnectRoom();
            update({ phase: "elsewhere", minimized: true });
          } else {
            claim(cur);
          }
        } else if (cur.phase === "idle" || cur.phase === "ended" || cur.phase === "rejoin") {
          if (endTimerRef.current) window.clearTimeout(endTimerRef.current);
          const info = msg.info || {};
          update({
            phase: "elsewhere",
            call: { id: msg.callId, ticketId: info.ticketId ?? null },
            ticketId: info.ticketId ?? null,
            peerName: info.peerName || "",
            peerRole: info.peerRole || "",
            direction: info.direction || null,
            viewerIsPatient: !!info.viewerIsPatient,
            minimized: true,
          });
        }
      } else if (msg.t === "release" && msg.callId != null) {
        claimsRef.current.delete(String(msg.callId));
        if (cur.phase === "elsewhere" && sameId(cur.call?.id, msg.callId)) {
          update(IDLE);
          // اگر تماس هنوز برقرار است و هیچ زبانه‌ای در آن نیست، راهِ برگشت نشان داده شود
          window.setTimeout(() => checkActive(), 1500);
        }
      } else if (msg.t === "who") {
        if (myClaimRef.current && OWN_PHASES.has(cur.phase)) claim(cur);
      }
    });
    syncRef.current = sync;
    return () => {
      sync.close();
      syncRef.current = { post: () => {}, close: () => {} };
    };
  }, [checkActive, claim, disconnectRoom, update]);

  /* ---------- بار اول، برگشتن به صفحه، وصل شدن دوباره‌ی ws ---------- */
  useEffect(() => {
    installAudioUnlock();
    // کتابخانه‌ی تماس از قبل بار شود: اگر نسخه‌ی تازه منتشر شده باشد، فایل قدیمی هنگام جواب دادن پیدا نمی‌شد
    const idle = window.requestIdleCallback || ((fn) => window.setTimeout(fn, 3000));
    idle(() => {
      import("livekit-client").catch(() => {});
    });
  }, []);

  useEffect(() => {
    if (remoteId == null) return;
    checkActive({ autoRejoin: true });
  }, [remoteId, checkActive]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") resync();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", resync);
    let wasConnected = true;
    const offWs = subscribeToConnectionStatus((s) => {
      const connected = s?.state === "connected";
      if (connected && !wasConnected) resync();
      wasConnected = connected;
    });
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", resync);
      offWs?.();
    };
  }, [resync]);

  /* ---------- بستن یا تازه کردن صفحه وسط تماس ---------- */
  useEffect(() => {
    const onBeforeUnload = (e) => {
      if (leavingForApp || !OWN_PHASES.has(stateRef.current.phase)) return;
      e.preventDefault();
      e.returnValue = "";
    };
    const onPageHide = () => {
      // the app link of the speaker / route buttons (p24push://) does not leave the page
      if (leavingForApp) return;
      const cur = stateRef.current;
      if (cur.phase === "outgoing" && cur.call?.id != null) {
        // تماسی که هنوز جواب نگرفته با بسته شدن صفحه لغو می‌شود، وگرنه طرف مقابل بی‌دلیل زنگ می‌خورد
        endVoiceCallOnUnload(cur.call.id);
      }
      // تماسِ برقرار لغو نمی‌شود: اگر صفحه تازه شده، دوباره وصل می‌شود. اگر بسته شده، سرور بعد از چند ثانیه تمامش می‌کند
      release();
      disconnectRoom();
    };
    // برگشت با دکمه‌ی «عقب» از حافظه‌ی مرورگر: اتاق قبلاً بسته شده، پس از سرور بپرس و دوباره وصل شو
    const onPageShow = (e) => {
      if (!e.persisted || !LIVE_PHASES.has(stateRef.current.phase)) return;
      stopRingtone();
      clearRingTimer();
      disconnectRoom();
      // the same call comes back: its timer and the phone's speaker route carry over (stateForCall keeps them)
      update((prev) => ({ ...IDLE, call: prev.call, startedAt: prev.startedAt, speaker: prev.speaker }));
      checkActive({ autoRejoin: true });
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [checkActive, disconnectRoom, release, update]);

  /* ---------- لینکِ اعلانِ تماس: /chats/12?call=34 ---------- */
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const linked = params.get("call");
    if (!linked || remoteId == null) return;
    const answer = params.get("answer") === "1";
    params.delete("call");
    params.delete("answer");
    const rest = params.toString();
    navigate({ pathname: location.pathname, search: rest ? `?${rest}` : "" }, { replace: true });
    (async () => {
      if (sameId(stateRef.current.call?.id, linked) && LIVE_PHASES.has(stateRef.current.phase)) return;
      let call = null;
      try {
        call = await getVoiceCall(linked);
      } catch {
        return;
      }
      if (!call) return;
      if (FINAL.has(call.status)) {
        const view = viewFor(call, remoteIdRef.current);
        showWarningToast(outcomeText(call, view.direction));
        return;
      }
      const view = viewFor(call, remoteIdRef.current);
      if (answer && call.status === "ringing" && view.direction === "in") {
        autoAnswerRef.current = call.id;
        update((prev) => ({
          ...stateForCall(prev, call, IDLE),
          phase: "consent",
          ...view,
          peerName: view.peerName || params.get("name") || "",
          peerAvatar: view.peerAvatar || safeAvatarUrl(params.get("avatar")),
          autoAnswer: true,
          direction: "in",
          minimized: false,
          busy: false,
          expiresAt: Date.now() + ringDelayMs(call),
        }));
        return;
      }
      checkActive();
    })();
  }, [location.search, location.pathname, navigate, remoteId, checkActive, update]);

  /* ---------- کارهای کاربر ---------- */

  /** دکمه‌ی تماس در هدر. اول رضایت، بعد شروع */
  const requestCall = useCallback(
    ({ ticketId, peerName, viewerIsPatient, kind }) => {
      const phase = stateRef.current.phase;
      if (phase === "elsewhere" || claimsRef.current.size > 0) {
        showWarningToast("یک تماس در زبانه‌ی دیگری در جریان است");
        return;
      }
      if (phase !== "idle" && phase !== "ended") return;
      if (endTimerRef.current) window.clearTimeout(endTimerRef.current);
      update(() => ({
        ...IDLE,
        phase: "consent",
        autoAnswer: false,
        peerAvatar: "",
        direction: "out",
        call: null,
        kind: kind === "video" ? "video" : "voice",
        ticketId,
        peerName: peerName || "",
        minimized: false,
        viewerIsPatient: !!viewerIsPatient,
      }));
    },
    [update]
  );

  const acceptConsent = useCallback(async (opts) => {
    const cur = stateRef.current;
    if (cur.phase !== "consent" || cur.busy) return;
    // پاسخ همین تماس همین حالا در راه است (دو بار اجرای افکت یا دو فراخوانی پشت‌سرهم): دومی ۴۰۹ می‌گرفت و تماس را قطع می‌کرد
    if (cur.direction === "in" && cur.call && sameId(answeringRef.current, cur.call.id)) return;
    const auto = opts?.auto === true && cur.direction === "in";
    // همین کلیک اجازه‌ی پخش صدا را هم می‌دهد
    unlockAudio();
    if (cur.direction === "out") {
      update({ busy: true });
      try {
        await preflightMicrophone();
      } catch (err) {
        showErrorToast(err?.message || micErrorText(err));
        update(IDLE);
        return;
      }
      if (stateRef.current.phase !== "consent") return;
      update({ phase: "outgoing" });
      try {
        const call = await startVoiceCall(cur.ticketId, cur.kind);
        if (!call) throw new Error("تماس برقرار نشد.");
        if (stateRef.current.phase !== "outgoing") {
          // در این فاصله لغو شد
          endVoiceCall(call.id).catch(() => {});
          return;
        }
        const next = {
          ...stateRef.current,
          call,
          busy: false,
          expiresAt: Date.now() + ringDelayMs(call),
          peerName: stateRef.current.peerName || call.calleeName || "",
        };
        update(next);
        claim(next);
        ringOutgoing(call);
      } catch (err) {
        showErrorToast(toUserMessage(err?.message, "تماس برقرار نشد."));
        update(IDLE);
      }
      return;
    }
    // پاسخ به تماس ورودی
    const callId = cur.call.id;
    stopRingtone();
    claim(cur); // بقیه‌ی زبانه‌ها همین حالا زنگ را قطع کنند
    if (auto) {
      // باز شدن از اعلان: کاربر همین حالا «پاسخ» را زده. صفحه‌ی تماس می‌ماند و پرسش
      // اجازه‌ی میکروفون روی همان صفحه می‌آید؛ قبول تماس پشت آن نمی‌ماند.
      clearRingTimer();
      answeringRef.current = callId;
      update({ phase: "connecting", busy: false });
      try {
        const res = await answerAutoCall({
          accept: async () => {
            const accepted = await acceptVoiceCall(callId);
            if (accepted) update((prev) => ({ ...prev, call: { ...prev.call, ...accepted } }));
            return accepted;
          },
          preflight: preflightMicrophone,
          connect: () => connectRoom(callId),
        });
        if (!res.ok) {
          showErrorToast(res.micError?.message || micErrorText(res.micError));
          endVoiceCall(callId).catch(() => {});
          finish("دسترسی میکروفون داده نشد");
        }
      } catch (err) {
        showErrorToast(toUserMessage(err?.message, "پاسخ به تماس انجام نشد."));
        finish("تماس وصل نشد");
      }
      return;
    }
    update({ busy: true });
    try {
      await preflightMicrophone();
    } catch (err) {
      showErrorToast(err?.message || micErrorText(err));
      release();
      // هنوز زنگ می‌خورد: کاربر می‌تواند اجازه بدهد و دوباره جواب دهد
      if (stateRef.current.phase === "consent" && sameId(stateRef.current.call?.id, callId)) {
        update({ phase: "incoming", busy: false });
        startRingtone("incoming", Math.max(1000, (stateRef.current.expiresAt || 0) - Date.now()));
      }
      return;
    }
    if (stateRef.current.phase !== "consent" || !sameId(stateRef.current.call?.id, callId)) return;
    clearRingTimer();
    answeringRef.current = callId;
    update({ busy: false });
    try {
      const accepted = await acceptVoiceCall(callId);
      if (accepted) update((prev) => ({ ...prev, call: { ...prev.call, ...accepted } }));
      await connectRoom(callId);
    } catch (err) {
      showErrorToast(toUserMessage(err?.message, "پاسخ به تماس انجام نشد."));
      finish("تماس وصل نشد");
    }
  }, [claim, connectRoom, finish, release, ringOutgoing, update]);

  /** رضایت نداد. اگر بیمار است، راه تماس امن را نشان بده */
  const declineConsent = useCallback(() => {
    const cur = stateRef.current;
    if (cur.direction === "in" && cur.call) {
      stopRingtone();
      clearRingTimer();
      closeCallNotification(cur.call.id);
      rejectVoiceCall(cur.call.id, "consent_declined").catch(() => {});
    }
    release();
    if (cur.viewerIsPatient) {
      update({ phase: "declined" });
    } else {
      update(IDLE);
    }
  }, [release, update]);

  const answerIncoming = useCallback(() => {
    unlockAudio();
    if (stateRef.current.phase === "incoming") update({ phase: "consent", busy: false });
  }, [update]);

  const rejectIncoming = useCallback(() => {
    const cur = stateRef.current;
    if (cur.call) {
      rejectVoiceCall(cur.call.id).catch(() => {});
      closeCallNotification(cur.call.id);
    }
    stopRingtone();
    clearRingTimer();
    update(IDLE);
  }, [update]);

  const hangUp = useCallback(() => {
    const cur = stateRef.current;
    if (cur.call?.id != null) endVoiceCall(cur.call.id).catch(() => {});
    finish(cur.phase === "outgoing" ? "تماس لغو شد" : "تماس تمام شد");
  }, [finish]);

  /** تماس برقرار است ولی هیچ زبانه‌ای در آن نیست: برگشت به آن */
  const rejoin = useCallback(() => {
    const cur = stateRef.current;
    if (cur.phase !== "rejoin" || cur.call?.id == null) return;
    unlockAudio();
    rejoinCountRef.current = 0;
    update({ phase: "connecting", reconnecting: true });
    connectRoom(cur.call.id);
  }, [connectRoom, update]);

  const toggleMute = useCallback(async () => {
    const room = roomRef.current;
    const cur = stateRef.current;
    if (!room) return;
    const nextMuted = !cur.muted;
    try {
      await room.localParticipant.setMicrophoneEnabled(!nextMuted);
      update({ muted: nextMuted });
    } catch (err) {
      showErrorToast(micErrorText(err));
    }
  }, [update]);

  /** روشن و خاموش کردنِ دوربین وسطِ تماس تصویری */
  const toggleCamera = useCallback(async () => {
    const room = roomRef.current;
    const cur = stateRef.current;
    if (!room || !isVideoCall(cur)) return;
    const next = !cur.camOn;
    try {
      await room.localParticipant.setCameraEnabled(next, { facingMode: cur.facing || "user" });
      const { Track } = await import("livekit-client");
      const localVideo = next ? room.localParticipant.getTrackPublication(Track.Source.Camera)?.videoTrack || null : null;
      update({ camOn: next, localVideo });
    } catch (err) {
      showWarningToast(cameraErrorText(err));
    }
  }, [update]);

  /** جابه‌جایی دوربین جلو و پشت (گوشی) */
  const flipCamera = useCallback(async () => {
    const room = roomRef.current;
    const cur = stateRef.current;
    if (!room || !isVideoCall(cur) || !cur.camOn) return;
    const facing = cur.facing === "environment" ? "user" : "environment";
    try {
      const { Track } = await import("livekit-client");
      const track = room.localParticipant.getTrackPublication(Track.Source.Camera)?.videoTrack;
      if (!track) return;
      await track.restartTrack({ facingMode: facing });
      update({ facing, localVideo: track });
    } catch (err) {
      showWarningToast(cameraErrorText(err));
    }
  }, [update]);

  const toggleSpeaker = useCallback(async () => {
    const room = roomRef.current;
    const cur = stateRef.current;
    // در اپ: صدا را خودِ اندروید جابه‌جا می‌کند (بلندگو ↔ گوشی یا بلوتوث)
    if (room && nativeCallTag()) {
      const wantSpeaker = !cur.speaker;
      if (routeNativeAudio(wantSpeaker ? "speaker" : "auto")) update({ speaker: wantSpeaker });
      return;
    }
    if (!room || !cur.speakerSupported || !Array.isArray(cur.outputs)) return;
    const next = !cur.speaker;
    const target = next
      ? cur.outputs.find((id) => id && id !== "default") || cur.outputs[0]
      : cur.outputs.includes("default")
        ? "default"
        : cur.outputs[0];
    try {
      await room.switchActiveDevice("audiooutput", target);
      update({ speaker: next });
    } catch {
      // ignore
    }
  }, [update]);


  // تماس‌گیرنده: وقتی وصل شد، تگ تماس نیتیو اپ را برداریم تا بلندگو/مسیر صدا/قطع برای او هم کار کند
  const callerNativeStartedRef = useRef(null);
  useEffect(() => {
    if (state.phase !== "active" || state.direction !== "out") return;
    const id = state.call?.id;
    if (id == null || callerNativeStartedRef.current === id) return;
    callerNativeStartedRef.current = id;
    if (adoptNativeTagForCaller(id)) update({ speakerSupported: true });
  }, [state.phase, state.direction, state.call?.id, update]);

  const resumeAudio = useCallback(() => {
    unlockAudio();
    roomRef.current?.startAudio?.().then(() => update({ audioBlocked: false })).catch(() => {});
  }, [update]);

  const openSafeCall = useCallback(() => {
    const ticketId = stateRef.current.ticketId;
    update(IDLE);
    openSafeCallEvent(ticketId);
  }, [update]);

  const closeOverlay = useCallback(() => update(IDLE), [update]);

  /** کوچک کردن صفحه‌ی تماس به یک نوار. تماس و صدا همان‌طور ادامه دارد */
  const minimize = useCallback(() => {
    update({ minimized: true });
    // صفحهٔ اتاق (دکمهٔ «پاسخ» اپ): کوچک کردن یعنی برو به گفت‌وگو و تماس همان‌جا نوار باشد
    // آدرس واقعی روی سایت /_/calls/room است؛ بدون برداشتن /_ این شرط هیچ‌وقت درست نبود و کوچک‌کردن روی صفحهٔ خالی اتاق می‌ماند
    if (/^\/calls\/room\/?$/.test(fromBrowserPath(window.location.pathname))) {
      const cur = stateRef.current;
      const ticket = cur.call?.ticketId ?? cur.ticketId ?? new URLSearchParams(window.location.search).get("ticket");
      navigate(chatPathAfterCall(ticket), { replace: true });
    }
  }, [navigate, update]);
  const expand = useCallback(() => update({ minimized: false }), [update]);

  useEffect(
    () => () => {
      stopRingtone();
      clearRingTimer();
      disconnectRoom();
      release();
    },
    [disconnectRoom, release]
  );

  useEffect(() => {
    if (state.phase !== "consent" || autoAnswerRef.current == null) return;
    if (!sameId(state.call?.id, autoAnswerRef.current)) return;
    // جواب دادن از صفحهٔ قفل: میکروفون تا باز شدن قفل در دسترس نیست و تماس همان لحظه قطع می‌شد؛ تا دیده شدن صفحه صبر می‌کنیم
    const go = () => {
      autoAnswerRef.current = null;
      acceptConsent({ auto: true });
    };
    if (document.visibilityState === "visible") {
      go();
      return undefined;
    }
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      document.removeEventListener("visibilitychange", onVisible);
      if (sameId(stateRef.current.call?.id, autoAnswerRef.current)) go();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [state.phase, state.call, acceptConsent]);

  const value = useMemo(
    () => ({
      state,
      busy: state.phase !== "idle" && state.phase !== "ended",
      requestCall,
    }),
    [state, requestCall]
  );

  return (
    <VoiceCallContext.Provider value={value}>
      {children}
      <div ref={audioHostRef} hidden aria-hidden="true" />
      <VoiceCallOverlay
        state={state}
        onAcceptConsent={acceptConsent}
        onDeclineConsent={declineConsent}
        onAnswer={answerIncoming}
        onReject={rejectIncoming}
        onHangUp={hangUp}
        onRejoin={rejoin}
        onToggleMute={toggleMute}
        onToggleCamera={toggleCamera}
        onFlipCamera={flipCamera}
        onToggleSpeaker={toggleSpeaker}
        onResumeAudio={resumeAudio}
        onUseSafeCall={openSafeCall}
        onClose={closeOverlay}
        onMinimize={minimize}
        onExpand={expand}
      />
    </VoiceCallContext.Provider>
  );
}
