/**
 * زیر پیام سیستمیِ تماس (system === "VOICE_CALL"): مدت تماس و پخش ضبط.
 * تماسِ مربوط از فهرست تماس‌های گفتگو، با system_message_id پیدا می‌شود.
 */

import { useEffect, useRef, useState } from "react";
import { useTicketCall } from "./useTicketCall";
import AudioWaveformPlayer from "../components/AudioWaveformPlayer";
import { useAudioPlayer } from "../context/AudioPlayerContext";
import { fetchVoiceCallRecordingBlob, reportVoiceCallRecordingShared } from "../api/voiceCall";
import { formatCallDuration } from "./format";
import { audioDownloadName, audioExtension, saveAudioBlob } from "../utils/audioDownload";
import { SHARE_RESULT, shareOrDownloadBlob } from "../utils/fileShare";
import { toUserMessage } from "../utils/userMessage";
// فقط قاعده‌های :has(> .vc-message) برای حباب سیستمیِ والد (MessageList) هنوز اینجاست
import "./voiceCall.css";

/**
 * پخش ضبط تماس با همان پخش‌کننده‌ی پیام‌های صوتیِ گفتگو (موج صدا، سرعت، نوار پخش بالای صفحه).
 * فایل با کوکی ورود گرفته می‌شود و نشانی blob به پخش‌کننده می‌رسد، چون پخش‌کننده کوکی نمی‌فرستد.
 */
function RecordingPlayer({ call, ticketId, messageId }) {
  const audio = useAudioPlayer();
  const [blobUrl, setBlobUrl] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const blobRef = useRef(null);
  // خود فایل، تا دانلود و پخش هر کدام اول شد، دیگری دوباره نگیردش
  const fileRef = useRef(null);
  const playerId = `voice-call-${call.id}`;

  useEffect(
    () => () => {
      if (blobRef.current) URL.revokeObjectURL(blobRef.current);
      blobRef.current = null;
      fileRef.current = null;
    },
    []
  );

  const getFile = async (failMessage, opts) => {
    let blob = fileRef.current;
    if (!blob) {
      try {
        blob = await fetchVoiceCallRecordingBlob(call.id, opts);
      } catch (err) {
        const e = new Error(err?.message || failMessage);
        e.userMessage = e.message;
        throw e;
      }
      fileRef.current = blob;
    }
    return { blob, name: audioDownloadName("voiceCall", call.created_at, audioExtension(blob.type)) };
  };

  const onDownload = async () => {
    const { blob, name } = await getFile("دانلود فایل صوتی انجام نشد.", { download: true });
    saveAudioBlob(blob, name);
  };

  /** اشتراکِ خودِ فایل، و اگر واقعاً به اشتراک رفت، ثبتش در سرور. */
  const onShare = async () => {
    const { blob, name } = await getFile("اشتراک فایل صوتی انجام نشد.");
    const result = await shareOrDownloadBlob(blob, name, { title: "ضبط تماس" });
    if (result === SHARE_RESULT.SHARED) reportVoiceCallRecordingShared(call.id);
  };

  const isActive = audio?.currentPlayerId === playerId;
  const playback = audio?.playback || {};

  const onPlayPause = async () => {
    if (!audio?.playTrack) return;
    if (isActive) {
      audio.togglePlayPause?.();
      return;
    }
    let url = blobUrl;
    if (!url) {
      setLoading(true);
      setError("");
      try {
        if (!fileRef.current) fileRef.current = await fetchVoiceCallRecordingBlob(call.id);
        url = URL.createObjectURL(fileRef.current);
        blobRef.current = url;
        setBlobUrl(url);
      } catch (err) {
        setError(toUserMessage(err?.message, "پخش صدا انجام نشد."));
        return;
      } finally {
        setLoading(false);
      }
    }
    audio.playTrack({
      playerId,
      url,
      senderName: "تماس صوتی",
      senderRemoteId: null,
      senderAvatarUrl: null,
      messageCreatedAt: call.created_at || "",
      ticketId,
      messageId,
      sortKey: `${call.created_at || ""}-voice-call`,
    });
  };

  return (
    <>
      <div className="vc-message__player w-[260px] min-w-[220px] max-w-full">
        <AudioWaveformPlayer
          attachmentKey={playerId}
          remotePlayback
          isActive={isActive}
          isPlaying={isActive && !!playback.isPlaying}
          externalCurrentTime={isActive ? playback.currentTime : 0}
          externalDuration={isActive ? playback.duration : 0}
          externalIsLoading={loading || (isActive && !!playback.isLoading)}
          onPlayPause={onPlayPause}
          durationFallbackSec={call.durationSec || 0}
          onDownload={onDownload}
          onShare={onShare}
          shareNeedsConfirm
        />
      </div>
      {error && <span className="vc-message__error text-[0.8rem] opacity-75">{error}</span>}
    </>
  );
}

export default function VoiceCallMessage({ ticketId, messageId }) {
  const call = useTicketCall(ticketId, messageId);
  if (!call) return null;
  return (
    <div className="vc-message order-2 mt-1.5 flex w-full basis-full flex-col items-center gap-1.5 empty:hidden">
      {call.durationSec > 0 && <span>مدت تماس: {formatCallDuration(call.durationSec)}</span>}
      {/* ضبط تماس در گفتگو پخش نمی‌شود؛ فقط پشتیبانی به آن دسترسی دارد */}
    </div>
  );
}
