import { useEffect, useState } from "react";

/**
 * طول یک فایل صوتی را بدون پخش، فقط از سرآیند فایل می‌خواند.
 * ویس‌های ضبط‌شده در مرورگر (webm) طول ندارند و مرورگر Infinity می‌دهد؛
 * با پرش به انتهای فایل، مرورگر طول واقعی را حساب می‌کند.
 * نتیجه برای هر آدرس یک‌بار حساب و نگه داشته می‌شود، و هم‌زمان حداکثر ۳ فایل خوانده می‌شود.
 */
const cache = new Map();
const inflight = new Map();
const queue = [];
let running = 0;
const MAX_PARALLEL = 3;
const TIMEOUT_MS = 15000;

function pump() {
  while (running < MAX_PARALLEL && queue.length) {
    const job = queue.shift();
    running += 1;
    job().finally(() => {
      running -= 1;
      pump();
    });
  }
}

function measure(url) {
  return new Promise((resolve) => {
    const audio = new Audio();
    let done = false;
    const finish = (value) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      audio.removeAttribute("src");
      try {
        audio.load();
      } catch {
        // مهم نیست
      }
      resolve(value);
    };
    const check = () => {
      const d = audio.duration;
      if (Number.isFinite(d) && d > 0) {
        finish(d);
        return true;
      }
      return false;
    };
    const timer = setTimeout(() => finish(0), TIMEOUT_MS);
    audio.preload = "metadata";
    audio.addEventListener("loadedmetadata", () => {
      if (check()) return;
      // webm بدون طول: پرش به انتها، مرورگر طول را پیدا می‌کند
      try {
        audio.currentTime = 1e101;
      } catch {
        finish(0);
      }
    });
    audio.addEventListener("durationchange", check);
    audio.addEventListener("timeupdate", check);
    audio.addEventListener("error", () => finish(0));
    audio.src = url;
  });
}

export function probeAudioDuration(url) {
  if (!url) return Promise.resolve(0);
  if (cache.has(url)) return Promise.resolve(cache.get(url));
  if (inflight.has(url)) return inflight.get(url);
  const p = new Promise((resolve) => {
    queue.push(() =>
      measure(url).then((d) => {
        if (d > 0) cache.set(url, d);
        inflight.delete(url);
        resolve(d);
      })
    );
    pump();
  });
  inflight.set(url, p);
  return p;
}

/** طول فایل را برمی‌گرداند؛ تا وقتی معلوم نشده ۰ است. اگر enabled نبود، چیزی نمی‌خواند. */
export function useAudioDuration(url, enabled = true) {
  const [duration, setDuration] = useState(() => (url && cache.get(url)) || 0);
  useEffect(() => {
    if (!enabled || !url) return undefined;
    let alive = true;
    probeAudioDuration(url).then((d) => {
      if (alive && d > 0) setDuration(d);
    });
    return () => {
      alive = false;
    };
  }, [url, enabled]);
  return duration;
}
