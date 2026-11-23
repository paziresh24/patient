/**
 * «دانلود قبض» = the ticket drawn as one PDF page (html2canvas → jsPDF). Sharing lives in receiptShareSheet.tsx.
 */

/** The receipt as a PNG file, or null (no canvas, a tainted image, an old browser). */
export async function receiptImage(el: HTMLElement | null, fileName: string): Promise<File | null> {
  if (!el || typeof window === 'undefined') return null;
  // html2canvas measures the text baseline with a hidden <img> it adds to THIS page (not the copy); Tailwind's
  // img{display:block} skews that, so text was drawn ~10px low and every icon sat above its text (#2775)
  const metrics = document.createElement('style');
  metrics.textContent = METRICS_FIX;
  document.head.appendChild(metrics);
  // html2canvas reads images before onclone runs, so a src changed only on the copy was never loaded (the doctor's
  // photo came out as an empty circle): point the live photos at the same-origin route and wait for them first
  const restore = await sameOriginLivePhotos(el);
  try {
    const html2canvas = (await import(/* webpackChunkName: "html2canvas" */ 'html2canvas')).default;
    const canvas = await html2canvas(el, {
      scale: 2,
      useCORS: true,
      imageTimeout: 3000, // a slow photo must not hold the share sheet
      backgroundColor: '#ffffff',
      logging: false,
      ignoreElements: (node: Element) => (node as HTMLElement).dataset?.shareHide === 'true',
      // the photo server sends no CORS header: draw photos through the site's own image route (same origin)
      onclone: (doc: Document) => prepareForImage(doc),
    });
    const blob: Blob | null = await new Promise(resolve => canvas.toBlob(b => resolve(b), 'image/png'));
    if (!blob) return null;
    return new File([blob], fileName, { type: 'image/png' });
  } catch {
    return null;
  } finally {
    metrics.remove();
    restore();
  }
}

/** Swap every cross-origin photo inside `el` to its same-origin URL, wait until each is drawn, and return an undo. */
export async function sameOriginLivePhotos(el: HTMLElement): Promise<() => void> {
  const undo: Array<() => void> = [];
  const waits: Promise<unknown>[] = [];
  el.querySelectorAll('img').forEach(node => {
    const img = node as HTMLImageElement;
    const before = img.getAttribute('src');
    const srcset = img.getAttribute('srcset');
    sameOriginImage(img);
    if (img.getAttribute('src') === before) return;
    if (srcset != null) img.removeAttribute('srcset');
    // the page's own photo component must not treat a failed same-origin copy as a dead photo (it would swap in the
    // fallback icon for good); it reads this mark in its onError
    img.dataset.exportSwap = 'true';
    undo.push(() => {
      delete img.dataset.exportSwap;
      if (before != null) img.setAttribute('src', before);
      if (srcset != null) img.setAttribute('srcset', srcset);
    });
    waits.push(
      Promise.race([
        img.decode ? img.decode().catch(() => undefined) : Promise.resolve(),
        new Promise(resolve => setTimeout(resolve, 3000)),
      ]),
    );
  });
  await Promise.all(waits);
  return () => undo.forEach(u => u());
}

/** only html2canvas's hidden measuring box (body > div with visibility hidden), never the page itself */
export const METRICS_FIX = 'body>div[style*="visibility: hidden"] img{display:inline-block!important}';

const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

/**
 * What the canvas cannot draw as the page does, fixed on html2canvas's copy of the page (the page itself is
 * untouched): letter-spacing breaks Persian letters apart; one-line truncation clips the name; the Toman sign
 * is a CSS mask (a black box on canvas); the font's Persian digits are a font feature the canvas drops.
 */
export function prepareForImage(doc: Document) {
  const style = doc.createElement('style');
  style.textContent =
    '*{letter-spacing:normal!important;font-feature-settings:normal!important}' +
    '.truncate{overflow:visible!important;text-overflow:clip!important;white-space:normal!important}';
  doc.head.appendChild(style);
  doc.querySelectorAll('img').forEach(img => sameOriginImage(img as HTMLImageElement));
  // what only the downloaded file shows (e.g. the office number, which the screen gives as a «تماس با مطب» button)
  doc.querySelectorAll('[data-export-only="true"]').forEach(el => {
    el.classList.remove('hidden');
    (el as HTMLElement).style.display = 'block';
  });
  doc.querySelectorAll('svg').forEach(svg => unmarginIcon(svg as SVGSVGElement));
  doc.querySelectorAll('.toman-sign').forEach(el => {
    const word = doc.createElement('span');
    word.textContent = 'تومان';
    word.style.fontSize = '0.85em';
    el.replaceWith(word);
  });
  const walker = doc.createTreeWalker(doc.body, 4 /* NodeFilter.SHOW_TEXT */);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (n.nodeValue && /[0-9]/.test(n.nodeValue)) n.nodeValue = n.nodeValue.replace(/[0-9]/g, c => FA_DIGITS[+c]);
  }
}

const MARGINS = ['margin', 'margin-block', 'margin-inline', 'margin-top', 'margin-right', 'margin-bottom', 'margin-left',
  'margin-block-start', 'margin-block-end', 'margin-inline-start', 'margin-inline-end'];

/**
 * html2canvas draws an icon as its own SVG file, carrying every computed style inline — the margin too, which inside that
 * file moves the drawing down by the margin and cuts its bottom (the map pin came out as a ring, info/check sat low).
 * The margin goes to a wrapper that keeps the layout; the icon itself gets none.
 */
export function unmarginIcon(svg: SVGSVGElement) {
  if (svg.parentElement?.closest('svg')) return;
  const cs = svg.ownerDocument.defaultView?.getComputedStyle(svg) ?? svg.style;
  const m = [cs.marginTop, cs.marginRight, cs.marginBottom, cs.marginLeft].map(v => v || '0px');
  if (m.every(v => parseFloat(v) === 0)) return;
  const wrap = svg.ownerDocument.createElement('span');
  // the wrapper takes the icon's place in its row: same display, alignment and flex settings
  const display = cs.display === 'inline' || cs.display === 'inline-block' ? 'inline-block' : 'block';
  wrap.style.cssText = `display:${display};line-height:0;margin:${m.join(' ')}`;
  (['vertical-align', 'align-self', 'order', 'flex-grow', 'flex-shrink', 'flex-basis'] as const).forEach(p => {
    const v = cs.getPropertyValue(p);
    if (v) wrap.style.setProperty(p, v);
  });
  MARGINS.forEach(p => svg.style.setProperty(p, '0px'));
  svg.replaceWith(wrap);
  wrap.appendChild(svg);
}

/** A cross-origin photo → `/_next/image?url=…` (pic.paziresh24.com is allowed there), so the canvas can read it. */
export function sameOriginImage(img: HTMLImageElement) {
  try {
    const src = img.getAttribute('src');
    if (!src || src.startsWith('data:') || src.startsWith('blob:')) return;
    const u = new URL(src, window.location.href);
    if (u.origin === window.location.origin || !/(^|\.)paziresh24\./.test(u.hostname)) return;
    img.setAttribute('src', `/_next/image?url=${encodeURIComponent(u.href)}&w=128&q=75`);
  } catch {
    /* leave it */
  }
}

export function downloadFile(file: File) {
  try {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  } catch {
    /* nothing to save to */
  }
}

/**
 * «دانلود قبض»: the ticket as one PDF page sized to it (the same drawing as the shared image); a PNG if the PDF
 * library cannot load. Returns false when nothing could be drawn.
 */
export async function downloadReceipt(el: HTMLElement | null, baseName: string, image?: Promise<File | null>): Promise<boolean> {
  const file = (await image) ?? (await receiptImage(el, `${baseName}.png`));
  if (!file) return false;
  try {
    // jspdf (html2pdf.js's own dependency) ships no type declarations in this repo
    // @ts-ignore
    const { jsPDF } = (await import(/* webpackChunkName: "jspdf" */ 'jspdf')) as { jsPDF: any };
    const url: string = await new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(String(fr.result));
      fr.onerror = reject;
      fr.readAsDataURL(file);
    });
    const size: { w: number; h: number } = await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
      img.onerror = reject;
      img.src = url;
    });
    // points throughout (jsPDF reads a custom page size in points): 300pt ≈ A6 width, the ticket keeps its proportions
    const w = 300;
    const m = 18;
    const h = (size.h / size.w) * w;
    const pdf = new jsPDF({ unit: 'pt', format: [w + 2 * m, h + 2 * m], orientation: 'portrait' });
    pdf.addImage(url, 'PNG', m, m, w, h, undefined, 'FAST'); // compressed: a few hundred KB, not MBs
    pdf.save(`${baseName}.pdf`);
  } catch {
    downloadFile(file);
  }
  return true;
}
