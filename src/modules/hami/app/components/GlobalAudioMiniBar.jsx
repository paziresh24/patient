import { useRouter } from "next/router";
import { useAudioPlayer, useSmoothPlaybackTime } from "../context/AudioPlayerContext";
import { toBrowserPath } from "../utils/hamiPaths";
import CloseIcon from "@/common/components/icons/close";
import PlayIcon from "../icons/PlayIcon";
import PauseIcon from "../icons/PauseIcon";

const VALID_SPEEDS = [0.5, 1, 1.5, 2];

function formatTime(seconds) {
  if (seconds == null || !Number.isFinite(seconds)) return "0:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

/** The player outside the messenger pages: a small pill at the top, same look as the one in the chat. */
export default function GlobalAudioMiniBar() {
  const router = useRouter();
  const { nowPlaying, playback, playbackSpeed, setPlaybackSpeed, stopPlayback, togglePlayPause } = useAudioPlayer() || {};
  const playing = !!playback?.isPlaying;
  const duration = playback?.duration ?? 0;
  const time = useSmoothPlaybackTime(!!nowPlaying?.url, playing);
  if (!nowPlaying?.url) return null;

  const name = nowPlaying.senderName || nowPlaying.title || "پیام صوتی";
  const ratio = duration > 0 ? Math.min(1, Math.max(0, time / duration)) : 0;
  const openChat = () => {
    if (!nowPlaying.ticketId) return;
    const q = nowPlaying.messageId != null ? `?m=${encodeURIComponent(nowPlaying.messageId)}` : "";
    router.push(`${toBrowserPath(`/chats/${nowPlaying.ticketId}`)}${q}`);
  };
  const cycleSpeed = () => {
    const next = VALID_SPEEDS[(VALID_SPEEDS.indexOf(playbackSpeed) + 1) % VALID_SPEEDS.length];
    setPlaybackSpeed?.(next);
  };

  return (
    <div
      dir="rtl"
      role="region"
      aria-label="پخش صوتی"
      className="fixed inset-x-0 z-[10500] flex justify-center px-2.5"
      style={{ top: "calc(env(safe-area-inset-top, 0px) + 8px)" }}
    >
      <div className="relative flex h-11 w-full max-w-[420px] items-center gap-2 overflow-hidden rounded-[22px] bg-white px-3 shadow-[0_2px_10px_rgba(0,0,0,0.16)]">
        <button
          type="button"
          className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center border-0 bg-transparent p-0 text-primary"
          onClick={togglePlayPause}
          disabled={playback?.isLoading}
          aria-label={playing ? "توقف" : "پخش"}
        >
          {playing ? <PauseIcon className="h-4 w-4" /> : <PlayIcon className="h-4 w-4" />}
        </button>
        <button
          type="button"
          className="flex min-w-0 flex-1 cursor-pointer items-baseline gap-1.5 border-0 bg-transparent p-0 text-start"
          onClick={openChat}
          disabled={!nowPlaying.ticketId}
        >
          <span className="overflow-hidden text-ellipsis whitespace-nowrap text-[13px] font-semibold text-slate-900">{name}</span>
          <span className="shrink-0 text-[11.5px] tabular-nums text-slate-500">
            · {formatTime(time)} از {formatTime(duration)}
          </span>
        </button>
        <button
          type="button"
          className="shrink-0 cursor-pointer rounded-full border-0 bg-primary/[0.08] px-2 py-0.5 text-[11.5px] font-semibold text-primary"
          onClick={cycleSpeed}
          aria-label={`سرعت پخش ${playbackSpeed}x`}
        >
          {playbackSpeed}x
        </button>
        <button
          type="button"
          className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center border-0 bg-transparent p-0 text-slate-500"
          onClick={stopPlayback}
          aria-label="بستن پخش صوتی"
        >
          <CloseIcon className="h-4 w-4" aria-hidden />
        </button>
        <span
          className="pointer-events-none absolute inset-x-3 bottom-0 h-0.5 origin-right bg-primary"
          style={{ transform: `scaleX(${ratio})` }}
          aria-hidden
        />
      </div>
    </div>
  );
}
