/**
 * دیکد فایل صوتی برای گرفتن موج و مدت، بدون ساختن AudioContext زنده.
 *
 * wavesurfer به‌صورت پیش‌فرض برای دیکد `new AudioContext({ sampleRate: 8000 })` می‌سازد.
 * در iOS ساختن AudioContext زنده با نرخ نمونه‌برداری غیربومی، سشن صوتی دستگاه را
 * دست‌کاری می‌کند و پخش <audio> بعد از آن بی‌صدا می‌شود (نوار پیش می‌رود ولی صدایی نمی‌آید).
 * OfflineAudioContext به خروجی صوتی دستگاه وصل نمی‌شود و این مشکل را ندارد.
 */
const PREFERRED_SAMPLE_RATE = 8000;
const FALLBACK_SAMPLE_RATE = 44100;

function createOfflineContext(sampleRate = PREFERRED_SAMPLE_RATE) {
  if (typeof window === "undefined") return null;
  const OfflineCtx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!OfflineCtx) return null;
  try {
    return new OfflineCtx(1, 1, sampleRate);
  } catch {
    try {
      return new OfflineCtx(1, 1, FALLBACK_SAMPLE_RATE);
    } catch {
      return null;
    }
  }
}

/**
 * @param {Blob} blob
 * @param {{ sampleRate?: number }} [options] نرخ نمونه‌برداری خروجی دیکد (پیش‌فرض 8kHz، فقط برای موج)
 * @returns {Promise<{ peaks: Float32Array[], duration: number, buffer: AudioBuffer } | null>}
 */
export async function decodeAudioPeaks(blob, { sampleRate } = {}) {
  const ctx = createOfflineContext(sampleRate);
  if (!ctx || !blob) return null;
  try {
    const arrayBuffer = await blob.arrayBuffer();
    const audioBuffer = await new Promise((resolve, reject) => {
      // Safari قدیمی فقط نسخه‌ی callback را دارد
      const maybePromise = ctx.decodeAudioData(arrayBuffer, resolve, reject);
      if (maybePromise && typeof maybePromise.then === "function") {
        maybePromise.then(resolve, reject);
      }
    });
    const peaks = [];
    for (let i = 0; i < audioBuffer.numberOfChannels; i += 1) {
      peaks.push(audioBuffer.getChannelData(i));
    }
    if (!peaks.length || !(audioBuffer.duration > 0)) return null;
    return { peaks, duration: audioBuffer.duration, buffer: audioBuffer };
  } catch {
    return null;
  }
}

/**
 * AudioBuffer دیکدشده را به WAV مونو ۱۶ بیتی تبدیل می‌کند.
 * برای فایل‌هایی که <audio> در iOS بی‌صدا پخش می‌کند (WebM/Opus ضبط‌شده در Chrome) صدای
 * دیکدشده را به قالبی می‌دهیم که همه‌جا پخش می‌شود.
 * @param {AudioBuffer} buffer
 * @returns {Blob}
 */
export function audioBufferToWavBlob(buffer) {
  const { numberOfChannels, sampleRate, length } = buffer;
  const channels = [];
  for (let i = 0; i < numberOfChannels; i += 1) channels.push(buffer.getChannelData(i));

  const dataSize = length * 2;
  const view = new DataView(new ArrayBuffer(44 + dataSize));
  const writeString = (offset, str) => {
    for (let i = 0; i < str.length; i += 1) view.setUint8(offset + i, str.charCodeAt(i));
  };
  writeString(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, "WAVE");
  writeString(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // مونو
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(36, "data");
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < length; i += 1) {
    let sample = 0;
    for (let c = 0; c < numberOfChannels; c += 1) sample += channels[c][i];
    sample = Math.max(-1, Math.min(1, sample / numberOfChannels));
    view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
    offset += 2;
  }
  return new Blob([view], { type: "audio/wav" });
}
