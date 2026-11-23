import { ReactElement, Ref, useEffect, useMemo, useRef, useState } from 'react';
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

const GLOW_FADE_MS = 500;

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
  active,
  analyser,
  working,
  bottom,
}: {
  /** shown at all: it fades out when this turns false, then stops drawing */
  active: boolean;
  analyser: AnalyserNode | null;
  working: boolean;
  /** px above the screen's bottom edge (the keyboard), so the glow rises from what the doctor sees */
  bottom: number;
}) => {
  const { VoiceBeam } = useFx();
  const [mounted, setMounted] = useState(active);
  useEffect(() => {
    if (active) {
      setMounted(true);
      return undefined;
    }
    const t = window.setTimeout(() => setMounted(false), GLOW_FADE_MS);
    return () => window.clearTimeout(t);
  }, [active]);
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
  if (!VoiceBeam || !mounted) return null;
  return (
    <VoiceBeam
      aria-hidden
      type="mobile"
      theme="light"
      level={level}
      motion={motion}
      className="pointer-events-none !absolute inset-x-0 top-0 transition-opacity duration-500"
      style={{ bottom, opacity: active ? 1 : 0 }}
    >
      <div className="h-full w-full" />
    </VoiceBeam>
  );
};

/** The wave pictures the panel only when the doctor is near the top of it: a long page would be a large picture. */
const MAX_SCROLL = 1600;
/** If the picture is not ready by then, the assistant opens without the wave rather than keep the doctor waiting. */
const PICTURE_TIMEOUT_MS = 300;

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

/** The picture the opening took: the panel does not change under the assistant, so the closing wave reuses it. */
let lastPanel: { canvas: HTMLCanvasElement; key: string } | null = null;
const keyOf = ({ width, height, scale }: CaptureRequest) => `${width}x${height}@${scale}`;

/** What the doctor sees of the panel right now, as a picture the wave can bend (kept for the closing wave). */
const pictureOfPanel = async (request: CaptureRequest): Promise<HTMLCanvasElement> => {
  const canvas = await drawPanel(request);
  lastPanel = { canvas, key: keyOf(request) };
  return canvas;
};

/**
 * The panel pictured ahead of time (owner: «چرا بعضی اوقات اون انیمیشن ورود رو نشون نمیده» — the picture taken at the
 * tap was often not ready in time, and the wave was dropped): taken while the doctor is idle on the panel, so a tap
 * starts the wave at once. Good for a while, as long as the page has not scrolled or resized since.
 */
type Picture = { canvas: HTMLCanvasElement; width: number; height: number; scale: number; scrollY: number; at: number };
let warm: Picture | null = null;
let warming: Promise<Picture | null> | null = null;
const WARM_FRESH_MS = 120_000;
const isFresh = (p: Picture | null, width = window.innerWidth, height = window.innerHeight): p is Picture =>
  !!p &&
  Date.now() - p.at < WARM_FRESH_MS &&
  p.scrollY === Math.round(window.scrollY) &&
  Math.abs(p.width - width) <= 2 &&
  Math.abs(p.height - height) <= 2;

export const warmPanelPicture = (): Promise<Picture | null> => {
  if (typeof window === 'undefined' || !fx.snapshot || document.hidden || window.scrollY > MAX_SCROLL) return Promise.resolve(null);
  if (isFresh(warm)) return Promise.resolve(warm);
  const width = window.innerWidth;
  const height = window.innerHeight;
  const scale = Math.min(2, window.devicePixelRatio || 1);
  const scrollY = Math.round(window.scrollY);
  warming ??= drawPanel({ width, height, scale })
    .then(canvas => (warm = { canvas, width, height, scale, scrollY, at: Date.now() }))
    .catch(() => null)
    .finally(() => {
      warming = null;
    });
  return warming;
};

/** The warm picture at the size the wave asks for (a resize is one drawImage). */
const fitted = (p: Picture, { width, height, scale }: CaptureRequest) => {
  if (p.scale === scale && p.width === width && p.height === height) return p.canvas;
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(width * scale));
  c.height = Math.max(1, Math.round(height * scale));
  c.getContext('2d')?.drawImage(p.canvas, 0, 0, c.width, c.height);
  return c;
};

/** For the opening wave: the warm picture if it is still true to the screen (or about to be), else one taken now. */
const panelForOpening = async (request: CaptureRequest): Promise<HTMLCanvasElement> => {
  const ready = isFresh(warm, request.width, request.height) ? warm : await warming;
  if (isFresh(ready ?? null, request.width, request.height)) {
    const canvas = fitted(ready as Picture, request);
    lastPanel = { canvas, key: keyOf(request) };
    return canvas;
  }
  return pictureOfPanel(request);
};

const drawPanel = async ({ width, height, scale }: Pick<CaptureRequest, 'width' | 'height' | 'scale'>): Promise<HTMLCanvasElement> => {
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
      // the character's circle is not in the picture: the wave leaves from it, and it comes back on its own after
      if (el.closest?.('[data-assistant-anchor]')) return true;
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
  const capture = useMemo(() => (request: CaptureRequest) => request.slot === 'revealed' ? clear(request) : panelForOpening(request), []);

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

/** The closing wave can run: the same conditions as the opening, and the opening's picture of the panel to return to. */
export const canCloseWithWave = () => {
  if (!fx?.DistortionWave || !lastPanel || typeof window === 'undefined') return false;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || window.scrollY > MAX_SCROLL) return false;
  return !!document.createElement('canvas').getContext('webgl2');
};

/** How long the closing waits for the wave to be ready, then for it to end, before it lets go anyway. */
const CLOSE_READY_MS = 350;
const CLOSE_MAX_MS = 1800;

/**
 * Back or a tap on the panel (owner, 2026-11-23: «موقع بک یا بستن دستیار باید همراه با انیمیشن باشه»): the opening run
 * backwards — the wave rises over the assistant, puts the panel back (the picture the opening took) and folds into the
 * character's circle. `onDone` lets the layer go when it ends, or straight away if it cannot run.
 */
export const AssistantCloseWave = ({ onDone }: { onDone: () => void }) => {
  const { DistortionWave } = useFx();
  const wave = useRef<DistortionWaveHandle>(null);
  const [revealed, setRevealed] = useState(true);
  const [gone, setGone] = useState(false);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const finishRef = useRef<() => void>(() => undefined);
  const source = useMemo(() => {
    if (typeof document === 'undefined') return undefined;
    const r = document.querySelector('[data-assistant-anchor]')?.getBoundingClientRect();
    return r && r.width ? { x: r.left, y: r.top, w: r.width, h: r.height } : undefined;
  }, []);
  const capture = useMemo(
    () => (request: CaptureRequest) =>
      request.slot === 'revealed' ? clear(request) : lastPanel?.key === keyOf(request) ? lastPanel.canvas : pictureOfPanel(request),
    [],
  );

  useEffect(() => {
    let done = false;
    let started = false;
    const finish = () => {
      if (done) return;
      done = true;
      setGone(true);
      doneRef.current();
    };
    finishRef.current = finish;
    if (!DistortionWave) {
      finish();
      return undefined;
    }
    const notReady = window.setTimeout(() => !started && finish(), CLOSE_READY_MS);
    const cap = window.setTimeout(finish, CLOSE_MAX_MS);
    const raf = window.requestAnimationFrame(() => {
      Promise.resolve(wave.current?.prepare())
        .then(() => {
          if (done) return;
          started = true;
          setRevealed(false);
        })
        .catch(finish);
    });
    return () => {
      window.clearTimeout(notReady);
      window.clearTimeout(cap);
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
      onFinish={shown => {
        if (!shown) finishRef.current();
      }}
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
// drawn at 0.84 of the box: the library's canvas is fixed, and the working hop (26 units, not settable) cut the
// full-size body's top; the smaller body is shown larger (BOT_SCALE) so it looks the same, with room to hop
const LOGO_OUTLINE =
  'M86.34 45.78L86.25 44.30L86.15 42.81L86.07 41.32L85.98 39.84L85.88 38.35L85.80 36.85L85.71 35.37L85.52 33.90L85.14 32.45L84.56 31.08L83.78 29.81L82.85 28.66L81.77 27.63L80.56 26.76L79.34 25.91L78.11 25.05L76.90 24.20L75.67 23.35L74.44 22.51L73.20 21.68L71.94 20.89L70.67 20.11L69.39 19.36L68.09 18.63L66.77 17.93L65.44 17.26L64.10 16.60L62.75 15.97L61.39 15.37L60.03 14.76L58.67 14.15L57.31 13.54L55.95 12.94L54.59 12.33L53.19 11.81L51.75 11.48L50.26 11.36L48.77 11.41L47.30 11.67L45.89 12.14L44.53 12.75L43.18 13.36L41.82 13.98L40.46 14.59L39.11 15.21L37.74 15.82L36.39 16.44L35.05 17.09L33.72 17.76L32.40 18.46L31.10 19.18L29.81 19.93L28.54 20.69L27.27 21.49L26.03 22.31L24.79 23.14L23.57 23.98L22.33 24.83L21.10 25.67L19.87 26.51L18.64 27.35L17.51 28.31L16.52 29.42L15.69 30.65L15.03 31.99L14.58 33.41L14.32 34.87L14.22 36.36L14.12 37.85L14.04 39.33L13.95 40.83L13.86 42.31L13.77 43.80L13.68 45.29L13.64 46.77L13.63 48.26L13.62 49.76L13.63 51.24L13.64 52.73L13.65 54.23L13.75 55.71L13.83 57.20L13.92 58.69L14.01 60.17L14.10 61.66L14.19 63.15L14.27 64.63L14.46 66.11L14.85 67.55L15.43 68.92L16.21 70.19L17.14 71.35L18.23 72.37L19.43 73.24L20.65 74.10L21.88 74.95L23.09 75.80L24.31 76.66L25.55 77.50L26.79 78.32L28.04 79.12L29.32 79.90L30.60 80.64L31.91 81.37L33.23 82.07L34.54 82.75L35.89 83.41L37.24 84.04L38.60 84.64L39.96 85.25L41.32 85.85L42.68 86.46L44.04 87.06L45.41 87.67L46.79 88.20L48.24 88.53L49.73 88.64L51.22 88.59L52.69 88.33L54.10 87.87L55.46 87.25L56.81 86.64L58.17 86.03L59.53 85.41L60.89 84.80L62.25 84.19L63.60 83.56L64.94 82.91L66.27 82.24L67.59 81.54L68.89 80.83L70.19 80.08L71.46 79.31L72.72 78.52L73.97 77.70L75.20 76.86L76.43 76.02L77.66 75.18L78.89 74.34L80.12 73.50L81.35 72.65L82.48 71.70L83.47 70.59L84.31 69.35L84.95 68.01L85.41 66.60L85.67 65.13L85.78 63.64L85.87 62.15L85.95 60.67L86.04 59.18L86.14 57.69L86.23 56.21L86.32 54.72L86.36 53.23L86.36 51.74L86.37 50.25L86.37 48.76L86.36 47.27Z';
const BOT_SCALE = 1 / 0.84;
const BOT_BLUE = '#3861fb';
/**
 * The character, played back rather than computed (owner, 2026-11-23: «خیلی کنده کلا این انیمیشن‌ها … روی موبایل»):
 * drawing the fabric body live (bot-avatars) took ~80% of a mid phone's main thread at every moment, assistant open
 * or not. Each state was recorded once from the library itself — same outline, blue, fabric, white face and motion,
 * looping seamlessly — into a sprite sheet (public/images/doctor-assistant), and is played at 20 fps on a small
 * canvas: one drawImage a frame. A sheet loads only when its state is first shown.
 */
type BotMode = 'idle' | 'busy' | 'done' | 'question' | 'offline';
type Sheet = { src: string; frames: number };
const SHEETS: Record<'idle' | 'busy' | 'done' | 'offline', Sheet> = {
  idle: { src: '/images/doctor-assistant/bot-idle.webp', frames: 182 },
  busy: { src: '/images/doctor-assistant/bot-busy.webp', frames: 118 },
  done: { src: '/images/doctor-assistant/bot-done.webp', frames: 139 },
  offline: { src: '/images/doctor-assistant/bot-offline.webp', frames: 99 },
};
/** The sheets' layout: square frames of FRAME px (the library's canvas, 1.5× the body, at 2×), SHEET_COLS a row. */
const FRAME = 114;
const SHEET_COLS = 12;
const FPS = 20;
const sheetOf = (mode: BotMode) => SHEETS[mode === 'question' ? 'done' : mode];
const images = new Map<string, HTMLImageElement>();
const imageOf = (src: string) => {
  let img = images.get(src);
  if (!img) {
    img = new Image();
    img.decoding = 'async';
    img.src = src;
    images.set(src, img);
  }
  return img;
};

export const AssistantBot = ({ mode, size, paused = false }: { mode: BotMode; size: number; paused?: boolean }) => {
  const body = Math.round(size * BOT_SCALE);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  const sheet = sheetOf(mode);

  useEffect(() => {
    const img = imageOf(sheet.src);
    let alive = true;
    if (img.complete && img.naturalWidth) setReady(true);
    else {
      setReady(false);
      img.addEventListener('load', () => alive && setReady(true), { once: true });
    }
    return () => {
      alive = false;
    };
  }, [sheet.src]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const img = imageOf(sheet.src);
    if (!ready || !canvas) return undefined;
    const px = Math.round(body * 1.5 * Math.min(2, window.devicePixelRatio || 1));
    canvas.width = px;
    canvas.height = px;
    const g = canvas.getContext('2d');
    if (!g) return undefined;
    const draw = (i: number) => {
      g.clearRect(0, 0, px, px);
      g.drawImage(img, (i % SHEET_COLS) * FRAME, Math.floor(i / SHEET_COLS) * FRAME, FRAME, FRAME, 0, 0, px, px);
    };
    const still = paused || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    draw(0);
    if (still) return undefined;
    let raf = 0;
    let visible = true;
    const start = performance.now();
    let last = -1;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (!visible || document.hidden) return;
      const i = Math.floor(((now - start) / 1000) * FPS) % sheet.frames;
      if (i === last) return;
      last = i;
      draw(i);
    };
    raf = requestAnimationFrame(tick);
    const io = typeof IntersectionObserver === 'function' ? new IntersectionObserver(e => (visible = e[0]?.isIntersecting ?? true)) : null;
    io?.observe(canvas);
    return () => {
      cancelAnimationFrame(raf);
      io?.disconnect();
    };
  }, [ready, sheet, body, paused]);

  if (!ready) {
    // the same body, still, until its sheet has loaded
    return (
      <svg aria-hidden width={body} height={body} viewBox="0 0 100 100">
        <path d={LOGO_OUTLINE} fill={BOT_BLUE} />
        <ellipse cx="42.4" cy="45" rx="3" ry="4.2" fill="#fff" />
        <ellipse cx="57.6" cy="45" rx="3" ry="4.2" fill="#fff" />
      </svg>
    );
  }
  // the library's own box: 1.5× the body, the body a little below its centre, so hops have room above
  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className="pointer-events-none block shrink-0"
      style={{
        width: body * 1.5,
        height: body * 1.5,
        margin: `${-body * 0.35}px ${-body * 0.25}px ${-body * 0.15}px`,
      }}
    />
  );
};
