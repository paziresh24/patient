import { ReactElement, Ref, useEffect, useMemo, useRef, useState } from 'react';
import type { BotAvatarProps } from 'bot-avatars';
import type { VoiceBeamProps } from 'voice-glow';
import type { CaptureRequest, DistortionWaveHandle, DistortionWaveProps, snapshot as snapshotFn } from 'distortion-waves';

/**
 * The assistant's two effects from libraries.dev (owner, 2026-11-23: «از اینا استفاده کن», pointing at /voice and
 * /waves): a colourful wave that carries the panel into the assistant when it opens, and a glow under the field that
 * rises with the doctor's voice and sweeps while the assistant works. Both are MIT, client-only (canvas / WebGL), and
 * loaded on their own chunk after the page settles, so the panel itself carries none of their weight.
 */
type Fx = {
  VoiceBeam?: (props: VoiceBeamProps) => ReactElement;
  DistortionWave?: (props: DistortionWaveProps & { ref?: Ref<DistortionWaveHandle> }) => ReactElement;
  snapshot?: typeof snapshotFn;
};
let fx: Fx = {};
let loading: Promise<void> | null = null;

export const preloadAssistantFx = () => {
  if (typeof window === 'undefined') return Promise.resolve();
  loading ??= Promise.all([import('voice-glow'), import('distortion-waves')])
    .then(([voice, wave]) => {
      fx = {
        VoiceBeam: voice.VoiceBeam as Fx['VoiceBeam'],
        DistortionWave: wave.DistortionWave as unknown as Fx['DistortionWave'],
        snapshot: wave.snapshot,
      };
    })
    .catch(() => {
      // no effects: the assistant works the same without them
      loading = null;
    });
  return loading;
};

/** The effects once loaded (a re-render when they arrive); until then the assistant draws without them. */
const useFx = () => {
  const [, arrived] = useState(0);
  useEffect(() => {
    if (fx.VoiceBeam) return;
    let alive = true;
    preloadAssistantFx().then(() => alive && arrived(n => n + 1));
    return () => {
      alive = false;
    };
  }, []);
  return fx;
};

/** Loudness 0–1 of what the microphone hears right now. */
const levelOf = (analyser: AnalyserNode, buf: Uint8Array) => {
  analyser.getByteTimeDomainData(buf);
  let sum = 0;
  for (let i = 0; i < buf.length; i += 1) {
    const v = (buf[i] - 128) / 128;
    sum += v * v;
  }
  return Math.min(1, Math.sqrt(sum / buf.length) * 3.2);
};

/**
 * The glow along the bottom of the screen (owner: «میخوام اون حالت روی کل صفحه باشه نه در اینپوت»): a soft breath
 * at rest, rising with the doctor's voice while recording, one beam sweeping side to side while the assistant works.
 */
export const AssistantScreenGlow = ({
  analyser,
  working,
  bottom,
}: {
  analyser: AnalyserNode | null;
  working: boolean;
  /** px above the screen's bottom edge (the keyboard), so the glow rises from what the doctor sees */
  bottom: number;
}) => {
  const { VoiceBeam } = useFx();
  const analyserRef = useRef(analyser);
  const workingRef = useRef(working);
  analyserRef.current = analyser;
  workingRef.current = working;
  const buf = useMemo(() => new Uint8Array(2048), []);
  // getters: sampled every frame by the glow, without re-rendering the assistant
  const level = useMemo(
    () => () => {
      const a = analyserRef.current;
      return a ? levelOf(a, buf.length === a.fftSize ? buf : new Uint8Array(a.fftSize)) : 0;
    },
    [buf],
  );
  const motion = useMemo(
    () => () => workingRef.current ? { gather: 1, offset: Math.sin(performance.now() / 650) * 0.85, stretch: 0.25, heldLevel: 0.55 } : null,
    [],
  );
  if (!VoiceBeam) return null;
  return (
    <VoiceBeam
      aria-hidden
      type="mobile"
      theme="light"
      level={level}
      motion={motion}
      className="pointer-events-none !absolute inset-x-0 top-0"
      style={{ bottom }}
    >
      <div className="h-full w-full" />
    </VoiceBeam>
  );
};

/** The wave pictures the panel only when the doctor is near the top of it: a long page would be a large picture. */
const MAX_SCROLL = 1600;
/** If the picture is not ready by then, the assistant opens without the wave rather than keep the doctor waiting. */
const PICTURE_TIMEOUT_MS = 900;

/**
 * The library draws the page through an SVG: borders the panel sets to zero still come out as hairlines and the digit
 * style is lost, so those are written out from what the browser computed.
 */
const faithful = (el: Element) => {
  const cs = getComputedStyle(el);
  const out: Record<string, string> = {};
  ['top', 'right', 'bottom', 'left'].forEach(side => {
    if (parseFloat(cs.getPropertyValue(`border-${side}-width`)) === 0) out[`border-${side}`] = 'none';
    else out[`border-${side}-color`] = cs.getPropertyValue(`border-${side}-color`);
  });
  if (parseFloat(cs.outlineWidth) === 0) out.outline = 'none';
  const features = cs.getPropertyValue('font-feature-settings');
  if (features && features !== 'normal') out['font-feature-settings'] = features;
  return out;
};

/** What the doctor sees of the panel right now, as a picture the wave can bend. */
const pictureOfPanel = async ({ width, height, scale }: CaptureRequest): Promise<HTMLCanvasElement> => {
  const root = document.getElementById('__next');
  const shot = fx.snapshot;
  if (!root || !shot) throw new Error('no panel to picture');
  const top = Math.max(0, window.scrollY);
  const { canvas } = await shot(root, {
    width,
    height: height + top,
    scale,
    background: getComputedStyle(document.body).backgroundColor || '#fff',
    // only what is on screen: anything above or below it is left out of the picture
    skip: el => {
      const r = el.getBoundingClientRect();
      return r.bottom < -40 || r.top > height + 40;
    },
    force: faithful,
  });
  if (!top) return canvas;
  const view = document.createElement('canvas');
  view.width = Math.round(width * scale);
  view.height = Math.round(height * scale);
  view.getContext('2d')?.drawImage(canvas, 0, -top * scale);
  return view;
};

/** The assistant side of the wave is drawn by the page itself, under the wave: a clear picture lets it show through. */
const clear = ({ width, height, scale }: CaptureRequest) => {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(width * scale));
  c.height = Math.max(1, Math.round(height * scale));
  return c;
};

/**
 * The opening, as on libraries.dev/waves (owner, 2026-11-23: «تبدیل پنل به این رو با همین ماژول انجام بده»): a picture
 * of the panel is taken the moment the globe is tapped, and the wave leaves the globe, pulls the panel toward it,
 * swells up the screen and leaves the assistant behind, its colour lingering on the edges. `onReady` tells the layer
 * when to show the assistant underneath — as the wave starts, or at once when there is no wave (no WebGL 2, less
 * motion asked, the page scrolled far, the picture too slow).
 */
export const AssistantOpenWave = ({ onReady }: { onReady: () => void }) => {
  const { DistortionWave } = useFx();
  const wave = useRef<DistortionWaveHandle>(null);
  const [revealed, setRevealed] = useState(false);
  const [gone, setGone] = useState(false);
  const readyRef = useRef(onReady);
  readyRef.current = onReady;
  const source = useMemo(() => {
    if (typeof document === 'undefined') return undefined;
    const r = document.querySelector('[data-assistant-anchor]')?.getBoundingClientRect();
    return r && r.width ? { x: r.left, y: r.top, w: r.width, h: r.height } : undefined;
  }, []);
  const capture = useMemo(() => (request: CaptureRequest) => request.slot === 'revealed' ? clear(request) : pictureOfPanel(request), []);

  useEffect(() => {
    let done = false;
    const ready = () => {
      if (done) return;
      done = true;
      readyRef.current();
    };
    const skip = () => {
      setGone(true);
      ready();
    };
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const webgl2 = !!document.createElement('canvas').getContext('webgl2');
    if (!DistortionWave || reduce || !webgl2 || window.scrollY > MAX_SCROLL) {
      skip();
      return undefined;
    }
    const timer = window.setTimeout(skip, PICTURE_TIMEOUT_MS);
    // the element mounts first, then the picture is taken, then the wave runs
    const raf = window.requestAnimationFrame(() => {
      Promise.resolve(wave.current?.prepare())
        .then(() => {
          if (done) return;
          window.clearTimeout(timer);
          setRevealed(true);
          // the wave covers the screen from its first frame; the assistant appears under it on the next
          window.requestAnimationFrame(ready);
        })
        .catch(skip);
    });
    return () => {
      window.clearTimeout(timer);
      window.cancelAnimationFrame(raf);
    };
  }, [DistortionWave]);

  if (!DistortionWave || gone) return null;
  return (
    <DistortionWave
      ref={wave}
      aria-hidden
      revealed={revealed}
      source={source}
      type="vertical"
      capture={capture}
      live={false}
      prewarm={false}
      onFinish={() => setGone(true)}
      className="pointer-events-none !fixed inset-0 z-10"
    >
      <div className="h-[100dvh] w-screen" />
    </DistortionWave>
  );
};

/**
 * The assistant's character (owner, 2026-11-23: «به جای کره از کاراکترهای libraries.dev/bots … شش‌ضلعی مثل لوگومون، رنگ
 * آبی خودمون، پارچه‌ای، حرکت‌هاش عین همان سایت»): the Paziresh24 logo's outline as the body, the site's blue, fabric,
 * and the library's own motion — it looks around and blinks at rest, hops while working, dozes off offline; a smile
 * while an answer waits unread.
 */
const LOGO_OUTLINE =
  'M93.26 44.98L93.15 43.21L93.04 41.44L92.94 39.67L92.83 37.90L92.72 36.13L92.62 34.35L92.51 32.58L92.29 30.83L91.83 29.11L91.14 27.48L90.22 25.96L89.11 24.59L87.82 23.37L86.38 22.33L84.93 21.32L83.47 20.30L82.02 19.29L80.56 18.27L79.10 17.27L77.62 16.29L76.12 15.34L74.61 14.42L73.08 13.52L71.53 12.66L69.96 11.82L68.38 11.02L66.79 10.24L65.18 9.49L63.56 8.77L61.94 8.05L60.32 7.32L58.70 6.60L57.08 5.88L55.46 5.16L53.80 4.53L52.08 4.14L50.31 4.00L48.54 4.06L46.79 4.37L45.11 4.93L43.49 5.65L41.88 6.38L40.26 7.12L38.64 7.85L37.03 8.58L35.41 9.31L33.80 10.05L32.20 10.82L30.62 11.62L29.05 12.45L27.50 13.31L25.97 14.20L24.45 15.11L22.94 16.06L21.46 17.03L19.99 18.02L18.53 19.02L17.06 20.03L15.60 21.03L14.13 22.03L12.67 23.03L11.32 24.18L10.14 25.50L9.15 26.97L8.37 28.56L7.83 30.25L7.52 31.99L7.40 33.76L7.29 35.53L7.19 37.30L7.08 39.08L6.98 40.85L6.87 42.62L6.76 44.39L6.72 46.16L6.70 47.93L6.69 49.71L6.70 51.48L6.71 53.25L6.73 55.03L6.84 56.80L6.94 58.57L7.05 60.34L7.15 62.11L7.26 63.88L7.37 65.65L7.47 67.42L7.69 69.18L8.16 70.89L8.85 72.52L9.77 74.04L10.88 75.42L12.18 76.63L13.61 77.67L15.06 78.69L16.52 79.70L17.97 80.72L19.42 81.74L20.89 82.74L22.37 83.72L23.86 84.67L25.38 85.59L26.91 86.48L28.46 87.35L30.03 88.18L31.60 88.99L33.20 89.77L34.81 90.52L36.43 91.24L38.05 91.96L39.67 92.68L41.29 93.40L42.91 94.12L44.53 94.84L46.18 95.48L47.91 95.87L49.68 96.00L51.45 95.94L53.20 95.63L54.88 95.08L56.50 94.35L58.11 93.62L59.73 92.89L61.35 92.16L62.96 91.43L64.58 90.70L66.19 89.95L67.79 89.18L69.37 88.38L70.94 87.55L72.49 86.70L74.03 85.81L75.55 84.89L77.05 83.95L78.53 82.98L80.00 81.98L81.46 80.98L82.93 79.98L84.39 78.98L85.86 77.98L87.32 76.97L88.67 75.83L89.85 74.51L90.84 73.04L91.61 71.44L92.16 69.76L92.47 68.01L92.59 66.24L92.70 64.47L92.80 62.70L92.91 60.93L93.02 59.16L93.13 57.39L93.24 55.62L93.28 53.85L93.29 52.07L93.30 50.30L93.30 48.52L93.29 46.75Z';
const BOT_BLUE = '#3861fb';
type BotModule = { BotAvatar: (props: BotAvatarProps) => ReactElement };
let bot: BotModule | null = null;
let botLoading: Promise<void> | null = null;
const loadBot = () => {
  botLoading ??= import('bot-avatars')
    .then(m => {
      bot = { BotAvatar: m.BotAvatar as unknown as BotModule['BotAvatar'] };
    })
    .catch(() => {
      botLoading = null;
    });
  return botLoading;
};

export const AssistantBot = ({ mode, size }: { mode: 'idle' | 'busy' | 'done' | 'question' | 'offline'; size: number }) => {
  const [, arrived] = useState(0);
  useEffect(() => {
    if (bot) return undefined;
    let alive = true;
    loadBot().then(() => alive && arrived(n => n + 1));
    return () => {
      alive = false;
    };
  }, []);
  if (!bot) {
    // the same body, still, until the character has loaded
    return (
      <svg aria-hidden width={size} height={size} viewBox="0 0 100 100">
        <path d={LOGO_OUTLINE} fill={BOT_BLUE} />
        <ellipse cx="41" cy="44" rx="3.6" ry="5" fill="#0f172a" />
        <ellipse cx="59" cy="44" rx="3.6" ry="5" fill="#0f172a" />
      </svg>
    );
  }
  const { BotAvatar } = bot;
  return (
    <BotAvatar
      aria-hidden
      type="hexagon"
      path={LOGO_OUTLINE}
      color={BOT_BLUE}
      shading="fabric"
      size={size}
      state={mode === 'busy' ? 'working' : mode === 'offline' ? 'sleeping' : 'default'}
      face={mode === 'done' || mode === 'question' ? 'mouth' : 'eyes'}
    />
  );
};
