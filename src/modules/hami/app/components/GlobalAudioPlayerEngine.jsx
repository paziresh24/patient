import { useEffect, useRef, useCallback } from "react";
import { useWavesurfer } from "@wavesurfer/react";
import { useAudioPlayer } from "../context/AudioPlayerContext";
import { decodeAudioPeaks, audioBufferToWavBlob } from "../utils/decodeAudioPeaks";
import { rememberAudioBlob } from "../utils/audioDownload";
import { needsPcmPlaybackOnApple } from "../utils/voiceRecorder";

/** نرخ نمونه‌برداری WAV جایگزین؛ برای صدای گفتار کافی است و حجم را پایین نگه می‌دارد */
const PCM_FALLBACK_SAMPLE_RATE = 16000;

/**
 * موتور پخش صوتی — همیشه mount است تا قبل از اولین play هم آماده باشد.
 * UI در GlobalAudioPlayerBar نمایش داده می‌شود.
 */
export default function GlobalAudioPlayerEngine() {
  const containerRef = useRef(null);
  const pendingUrlRef = useRef(null);
  const lastLoadedPlayerIdRef = useRef(null);
  const fetchAbortRef = useRef(null);
  const {
    nowPlaying,
    playbackSpeed,
    registerPlaybackEngine,
    updatePlayback,
    playbackTimeRef,
    playNextAfter,
  } = useAudioPlayer() || {};

  const rafRef = useRef(null);

  const { wavesurfer, isReady } = useWavesurfer({
    container: containerRef,
    waveColor: "rgba(59, 130, 246, 0.35)",
    progressColor: "var(--color-primary, #3b82f6)",
    cursorColor: "var(--color-primary, #3b82f6)",
    cursorWidth: 1,
    height: 28,
    barWidth: 2,
    barGap: 1,
    barRadius: 1,
    normalize: true,
    interact: true,
  });

  const syncCurrentTime = useCallback(() => {
    if (!wavesurfer) return;
    const t = wavesurfer.getCurrentTime();
    if (typeof t === "number" && !Number.isNaN(t)) {
      if (playbackTimeRef) playbackTimeRef.current = t;
      updatePlayback({ currentTime: t });
    }
  }, [wavesurfer, updatePlayback, playbackTimeRef]);

  const stopTimeLoop = useCallback(() => {
    if (rafRef.current != null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const startTimeLoop = useCallback(() => {
    if (!wavesurfer || rafRef.current != null) return;
    const tick = () => {
      if (!wavesurfer.isPlaying()) {
        rafRef.current = null;
        syncCurrentTime();
        return;
      }
      const t = wavesurfer.getCurrentTime();
      if (typeof t === "number" && !Number.isNaN(t) && playbackTimeRef) {
        playbackTimeRef.current = t;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  }, [wavesurfer, playbackTimeRef, syncCurrentTime]);

  const loadAndPlay = useCallback(
    async (url, rate = 1, startAt = 0) => {
      if (!wavesurfer || !url) return false;
      pendingUrlRef.current = url;
      fetchAbortRef.current?.abort();
      const abortController =
        typeof AbortController !== "undefined" ? new AbortController() : null;
      fetchAbortRef.current = abortController;
      updatePlayback({ isLoading: true, isPlaying: false });
      try {
        // wavesurfer.load(url) را مستقیم صدا نمی‌زنیم چون برای دیکد AudioContext زنده (8kHz)
        // می‌سازد و در iOS باعث پخش بی‌صدا می‌شود — دیکد با OfflineAudioContext انجام می‌شود.
        const res = await fetch(url, abortController ? { signal: abortController.signal } : undefined);
        if (!res.ok) throw new Error(`Failed to fetch ${url}: ${res.status}`);
        const blob = await res.blob();
        // دکمه‌ی دانلودِ همان پیام از همین Blob استفاده می‌کند و فایل را دوباره نمی‌گیرد
        rememberAudioBlob(url, blob);
        if (pendingUrlRef.current !== url) return false;
        // iOS فایل WebM/Opus ضبط‌شده در Chrome را با <audio> پخش می‌کند ولی بی‌صدا (فایل سالم است و
        // روی ویندوز صدا دارد)؛ در WebKit اپل صدا را خودمان دیکد می‌کنیم و به‌صورت WAV پخش می‌کنیم
        const usePcm = needsPcmPlaybackOnApple(blob.type, url);
        const decoded = await decodeAudioPeaks(
          blob,
          usePcm ? { sampleRate: PCM_FALLBACK_SAMPLE_RATE } : undefined
        );
        if (pendingUrlRef.current !== url) return false;
        const peaks = decoded?.peaks ?? [[0]];
        const media = wavesurfer.getMediaElement();
        if (usePcm && decoded?.buffer) {
          await wavesurfer.loadBlob(audioBufferToWavBlob(decoded.buffer), peaks, decoded.duration);
        } else if (blob.type && media?.canPlayType(blob.type) === "") {
          // مثل رفتار خود wavesurfer: اگر نوع blob قابل پخش نیست، از خود URL پخش شود
          await wavesurfer.load(url, peaks, decoded?.duration);
        } else {
          await wavesurfer.loadBlob(blob, peaks, decoded?.duration);
        }
        if (pendingUrlRef.current !== url) return false;
        if (typeof rate === "number") {
          wavesurfer.setPlaybackRate(rate);
        }
        if (startAt > 0) wavesurfer.setTime(startAt);
        await wavesurfer.play();
        if (pendingUrlRef.current !== url) return false;
        updatePlayback({ isLoading: false, isPlaying: true });
        return true;
      } catch (err) {
        const isAbort =
          err?.name === "AbortError" ||
          (err?.message && String(err.message).toLowerCase().includes("abort"));
        if (!isAbort) {
          console.error("[GlobalAudioPlayerEngine] load failed", err);
        }
        updatePlayback({ isLoading: false, isPlaying: false });
        return false;
      }
    },
    [wavesurfer, updatePlayback]
  );

  useEffect(() => {
    if (!registerPlaybackEngine) return undefined;
    return registerPlaybackEngine({
      loadAndPlay,
      pause: () => {
        wavesurfer?.pause();
        stopTimeLoop();
        syncCurrentTime();
        updatePlayback({ isPlaying: false });
      },
      toggle: () => {
        if (!wavesurfer) return;
        wavesurfer.playPause();
      },
      seek: (ratio) => {
        if (!wavesurfer) return;
        const clamped = Math.min(1, Math.max(0, Number(ratio) || 0));
        wavesurfer.seekTo(clamped);
        syncCurrentTime();
      },
      setRate: (rate) => {
        wavesurfer?.setPlaybackRate(rate);
      },
    });
  }, [registerPlaybackEngine, wavesurfer, loadAndPlay, updatePlayback, stopTimeLoop, syncCurrentTime]);

  useEffect(() => {
    if (!nowPlaying?.url) {
      lastLoadedPlayerIdRef.current = null;
      return;
    }
    if (!wavesurfer) return;
    if (lastLoadedPlayerIdRef.current === nowPlaying.playerId) return;

    lastLoadedPlayerIdRef.current = nowPlaying.playerId;
    void loadAndPlay(nowPlaying.url, playbackSpeed, nowPlaying.startAt || 0);
  }, [nowPlaying?.playerId, nowPlaying?.url, wavesurfer, playbackSpeed, loadAndPlay]);

  useEffect(() => {
    if (!wavesurfer) return undefined;

    const onPlay = () => {
      updatePlayback({ isPlaying: true, isLoading: false });
      startTimeLoop();
    };
    const onPause = () => {
      stopTimeLoop();
      syncCurrentTime();
      updatePlayback({ isPlaying: false });
    };
    const onFinish = () => {
      stopTimeLoop();
      syncCurrentTime();
      if (nowPlaying?.playerId) {
        playNextAfter?.(nowPlaying.playerId);
      }
    };
    const onReady = () => {
      const d = wavesurfer.getDuration();
      if (typeof d === "number" && !Number.isNaN(d)) {
        updatePlayback({ duration: d, isLoading: false });
      }
      syncCurrentTime();
    };
    const onError = (err) => {
      stopTimeLoop();
      const isAbort =
        err?.name === "AbortError" ||
        (err?.message && String(err.message).toLowerCase().includes("abort"));
      if (!isAbort) {
        console.error("[GlobalAudioPlayerEngine] playback error", err);
      }
      updatePlayback({ isLoading: false, isPlaying: false });
    };

    wavesurfer.on("play", onPlay);
    wavesurfer.on("pause", onPause);
    wavesurfer.on("finish", onFinish);
    wavesurfer.on("ready", onReady);
    wavesurfer.on("error", onError);

    return () => {
      stopTimeLoop();
      wavesurfer.un("play", onPlay);
      wavesurfer.un("pause", onPause);
      wavesurfer.un("finish", onFinish);
      wavesurfer.un("ready", onReady);
      wavesurfer.un("error", onError);
    };
  }, [
    wavesurfer,
    nowPlaying?.playerId,
    playNextAfter,
    updatePlayback,
    startTimeLoop,
    stopTimeLoop,
    syncCurrentTime,
  ]);

  useEffect(() => {
    if (wavesurfer && typeof playbackSpeed === "number") {
      wavesurfer.setPlaybackRate(playbackSpeed);
    }
  }, [wavesurfer, playbackSpeed]);

  useEffect(() => {
    if (!wavesurfer || !isReady) return;
    const d = wavesurfer.getDuration();
    if (typeof d === "number" && !Number.isNaN(d)) {
      updatePlayback({ duration: d });
    }
  }, [wavesurfer, isReady, nowPlaying?.playerId, updatePlayback]);

  return (
    <div
      ref={containerRef}
      className="global-audio-player-engine pointer-events-none absolute h-0 w-0 overflow-hidden opacity-0"
      aria-hidden="true"
    />
  );
}
