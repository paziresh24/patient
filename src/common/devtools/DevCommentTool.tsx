import { useCallback, useEffect, useRef, useState } from 'react';

type Comment = { id: string; comment: string; pathname: string; selector: string; rect?: { x: number; y: number; w: number; h: number }; status?: string };
type Picked = { el: Element; info: Record<string, unknown> };

const ROOT_ATTR = 'data-dev-comment-root';
const API = '/api/dev-comments';
const Z = 2147483000;

const cssPath = (el: Element) => {
  const parts: string[] = [];
  let node: Element | null = el;
  while (node && node.nodeType === 1 && parts.length < 6 && node !== document.body) {
    const testId = node.getAttribute('data-testid');
    if (node.id) {
      parts.unshift(`#${node.id}`);
      break;
    }
    let part = node.tagName.toLowerCase();
    if (testId) part += `[data-testid="${testId}"]`;
    else {
      const cls = String(node.getAttribute('class') ?? '')
        .split(/\s+/)
        .filter(c => c && !/[:[\]/!]/.test(c))
        .slice(0, 2);
      if (cls.length) part += `.${cls.join('.')}`;
      const sibs = node.parentElement ? Array.from(node.parentElement.children).filter(s => s.tagName === node!.tagName) : [];
      if (sibs.length > 1) part += `:nth-of-type(${sibs.indexOf(node) + 1})`;
    }
    parts.unshift(part);
    node = node.parentElement;
  }
  return parts.join(' > ');
};

/** React component names from the nearest fiber upward (dev builds keep them). */
const reactChain = (el: Element) => {
  const key = Object.keys(el).find(k => k.startsWith('__reactFiber$'));
  let fiber: any = key ? (el as any)[key] : null;
  const names: string[] = [];
  while (fiber && names.length < 8) {
    const t = fiber.type;
    const name = typeof t === 'function' ? t.displayName || t.name : typeof t === 'object' && t ? t.displayName || t.render?.name : null;
    if (name && !names.includes(name)) names.push(name);
    fiber = fiber.return;
  }
  return names;
};

const describe = (el: Element) => {
  const r = el.getBoundingClientRect();
  const cs = getComputedStyle(el);
  const pick = (...props: string[]) => Object.fromEntries(props.map(p => [p, cs.getPropertyValue(p)]));
  let bgAncestor = '';
  for (let n: Element | null = el; n; n = n.parentElement) {
    const bg = getComputedStyle(n).backgroundColor;
    if (bg && bg !== 'rgba(0, 0, 0, 0)') {
      bgAncestor = bg;
      break;
    }
  }
  return {
    selector: cssPath(el),
    components: reactChain(el),
    tag: el.tagName.toLowerCase(),
    text: (el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 120),
    html: el.outerHTML.slice(0, 500),
    rect: { x: Math.round(r.x), y: Math.round(r.y + window.scrollY), w: Math.round(r.width), h: Math.round(r.height) },
    style: {
      ...pick('color', 'background-color', 'font-size', 'font-weight', 'line-height', 'padding', 'margin', 'border-radius', 'border', 'display', 'gap'),
      backgroundBehind: bgAncestor,
    },
  };
};

export const DevCommentTool = () => {
  const [mode, setMode] = useState<'off' | 'pick' | 'write' | 'list'>('off');
  const [picked, setPicked] = useState<Picked | null>(null);
  const [text, setText] = useState('');
  const [comments, setComments] = useState<Comment[]>([]);
  const [box, setBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [toast, setToast] = useState('');
  const [kb, setKb] = useState(0);
  const modeRef = useRef(mode);
  modeRef.current = mode;

  const load = useCallback(() => {
    fetch(API)
      .then(r => r.json())
      .then(j => setComments(j.comments ?? []))
      .catch(() => undefined);
  }, []);
  useEffect(load, [load]);

  // The on-screen keyboard overlays the page: lift the sheets by its height.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () => setKb(Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)));
    update();
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    return () => {
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
    };
  }, []);

  const inTool = (t: EventTarget | null) => t instanceof Element && !!t.closest(`[${ROOT_ATTR}]`);

  // While picking, a tap selects the element instead of acting on it.
  useEffect(() => {
    if (mode !== 'pick') return;
    const onClick = (e: MouseEvent) => {
      if (inTool(e.target)) return;
      e.preventDefault();
      e.stopPropagation();
      const el = e.target as Element;
      setPicked({ el, info: describe(el) });
      setMode('write');
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [mode]);

  // Keep the highlight on the picked element.
  useEffect(() => {
    if (!picked) return setBox(null);
    let raf = 0;
    const tick = () => {
      const r = picked.el.getBoundingClientRect();
      setBox({ x: r.x, y: r.y, w: r.width, h: r.height });
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [picked]);

  const send = async () => {
    if (!text.trim()) return;
    const body = {
      comment: text.trim(),
      pathname: location.pathname,
      url: location.href,
      viewport: { w: window.innerWidth, h: window.innerHeight, dpr: window.devicePixelRatio, scrollY: Math.round(window.scrollY) },
      ...(picked?.info ?? { selector: '(کل صفحه)' }),
    };
    try {
      const res = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (!res.ok) throw new Error(String(res.status));
      setToast('ارسال شد ✓');
      setText('');
      setPicked(null);
      setMode('off');
      load();
    } catch {
      setToast('ارسال نشد، دوباره بزنید');
    }
    setTimeout(() => setToast(''), 2200);
  };

  const remove = async (id: string) => {
    await fetch(`${API}?id=${id}`, { method: 'DELETE' }).catch(() => undefined);
    load();
  };

  const here = comments.filter(c => c.pathname === location.pathname);
  const btn = 'rounded-full px-4 py-2 text-[14px] font-medium';

  return (
    <div {...{ [ROOT_ATTR]: '' }} dir="rtl" style={{ position: 'fixed', zIndex: Z, inset: 0, pointerEvents: 'none', fontFamily: 'inherit' }}>
      {box && (
        <div
          style={{
            position: 'fixed',
            left: box.x,
            top: box.y,
            width: box.w,
            height: box.h,
            outline: '2px solid #ef4444',
            background: 'rgba(239,68,68,0.12)',
            pointerEvents: 'none',
          }}
        />
      )}

      {mode === 'off' && (
        <div style={{ position: 'fixed', left: 12, bottom: 'calc(env(safe-area-inset-bottom) + 96px)', pointerEvents: 'auto', display: 'flex', gap: 8 }}>
          <button
            type="button"
            onClick={() => {
              load();
              setMode('list');
            }}
            className={`${btn} bg-white text-[#222] shadow-lg`}
            aria-label="فهرست کامنت‌ها"
          >
            {here.length} کامنت
          </button>
          <button type="button" onClick={() => setMode('pick')} className={`${btn} bg-[#ef4444] text-white shadow-lg`} aria-label="کامنت جدید">
            ✎ کامنت
          </button>
        </div>
      )}

      {mode === 'pick' && (
        <div
          style={{ position: 'fixed', left: 12, right: 12, top: 'calc(env(safe-area-inset-top) + 8px)', pointerEvents: 'auto' }}
          className="flex items-center justify-between rounded-xl bg-[#222] px-4 py-3 text-[14px] text-white shadow-lg"
        >
          <span>روی المان موردنظر بزنید</span>
          <button type="button" onClick={() => setMode('off')} className="text-[#fca5a5]">
            لغو
          </button>
        </div>
      )}

      {mode === 'write' && (
        <div
          // top-anchored: Android may overlay the keyboard without resizing anything, so a bottom sheet would sit under it
          style={{ position: 'fixed', left: 0, right: 0, top: 'env(safe-area-inset-top)', pointerEvents: 'auto' }}
          className="rounded-b-2xl bg-white p-4 shadow-[0_8px_30px_rgba(0,0,0,0.25)]"
        >
          <p className="mb-1 truncate text-[12px] text-[#737373]" dir="ltr">
            {picked ? `${(picked.info.components as string[])[0] ?? ''} ${picked.info.selector}` : 'کل صفحه'}
          </p>
          <textarea
            autoFocus
            value={text}
            onChange={e => setText(e.target.value)}
            rows={2}
            placeholder="چه چیزی باید درست شود؟"
            className="w-full resize-none rounded-xl bg-[#F2F2F2] p-3 text-[15px] outline-none"
          />
          <div className="mt-3 flex items-center gap-2">
            <button type="button" onClick={send} disabled={!text.trim()} className={`${btn} bg-primary text-white disabled:opacity-40`}>
              ارسال
            </button>
            <button type="button" onClick={() => setMode('pick')} className={`${btn} bg-[#F2F2F2] text-[#222]`}>
              انتخاب دوباره
            </button>
            <button
              type="button"
              onClick={() => {
                setPicked(null);
                setText('');
                setMode('off');
              }}
              className={`${btn} text-[#737373]`}
            >
              لغو
            </button>
          </div>
        </div>
      )}

      {mode === 'list' && (
        <div
          style={{ position: 'fixed', left: 0, right: 0, bottom: kb, maxHeight: '70vh', overflowY: 'auto', pointerEvents: 'auto', paddingBottom: kb ? 0 : 'env(safe-area-inset-bottom)' }}
          className="rounded-t-2xl bg-white p-4 shadow-[0_-8px_30px_rgba(0,0,0,0.25)]"
        >
          <div className="mb-2 flex items-center justify-between">
            <b className="text-[15px]">کامنت‌های این صفحه</b>
            <button type="button" onClick={() => setMode('off')} className="text-[14px] text-[#737373]">
              بستن
            </button>
          </div>
          {here.length === 0 && <p className="py-4 text-center text-[13px] text-[#737373]">کامنتی نیست</p>}
          {here.map(c => (
            <div key={c.id} className="flex items-start gap-2 border-t border-[#F2F2F2] py-2">
              <div className="min-w-0 flex-1">
                <p className="text-[14px]">{c.comment}</p>
                <p className="truncate text-[11px] text-[#a3a3a3]" dir="ltr">
                  {c.selector}
                </p>
              </div>
              <span className="shrink-0 text-[11px] text-[#737373]">{c.status === 'done' ? 'انجام شد' : 'باز'}</span>
              <button type="button" onClick={() => remove(c.id)} className="shrink-0 text-[13px] text-red-500">
                حذف
              </button>
            </div>
          ))}
        </div>
      )}

      {toast && (
        <div style={{ position: 'fixed', left: 0, right: 0, top: 'calc(env(safe-area-inset-top) + 12px)', display: 'flex', justifyContent: 'center' }}>
          <span className="rounded-full bg-[#222] px-4 py-2 text-[13px] text-white">{toast}</span>
        </div>
      )}
    </div>
  );
};

export default DevCommentTool;
