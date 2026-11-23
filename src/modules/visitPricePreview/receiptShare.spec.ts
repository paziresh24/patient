/** @jest-environment jsdom */

// jsdom has no matchMedia
if (!window.matchMedia)
  (window as any).matchMedia = () => ({
    matches: false,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  });

jest.mock('html2canvas', () => ({
  __esModule: true,
  default: jest.fn(async () => ({ toBlob: (cb: (b: Blob) => void) => cb(new Blob(['png'], { type: 'image/png' })) })),
}));

test("a paziresh24 photo is drawn through the site's own image route; others are left alone", () => {
  const { sameOriginImage } = jest.requireActual('./receiptShare');
  const img = document.createElement('img');
  img.setAttribute('src', 'https://pic.paziresh24.com/api/image/11700797?p=thumb');
  sameOriginImage(img);
  expect(img.getAttribute('src')).toBe('/_next/image?url=https%3A%2F%2Fpic.paziresh24.com%2Fapi%2Fimage%2F11700797%3Fp%3Dthumb&w=128&q=75');
  const other = document.createElement('img');
  other.setAttribute('src', 'https://example.com/a.png');
  sameOriginImage(other);
  expect(other.getAttribute('src')).toBe('https://example.com/a.png');
});

test('the copy drawn into the image: Persian digits, the Toman sign as a word, no letter-spacing', () => {
  const { prepareForImage } = jest.requireActual('./receiptShare');
  const doc = document.implementation.createHTMLDocument('x');
  doc.body.innerHTML = '<p class="tracking-wider">14061264</p><span><b>550,000</b><span class="toman-sign"></span></span>';
  prepareForImage(doc);
  expect(doc.body.textContent).toBe('۱۴۰۶۱۲۶۴۵۵۰,۰۰۰تومان');
  expect(doc.head.querySelector('style')?.textContent).toContain('letter-spacing:normal');
});

test('an icon keeps no margin of its own in the drawn copy (inside its SVG file the margin shifted and cut it)', () => {
  const { prepareForImage } = jest.requireActual('./receiptShare');
  const doc = document.implementation.createHTMLDocument('x');
  // html2canvas's copy carries every computed style inline, the logical margin too
  doc.body.innerHTML =
    '<div style="display:flex"><svg id="pin" style="margin: 4px 0px 0px; margin-block: 4px 0px; flex-shrink: 0; align-self: center" width="16" height="16"><circle r="3"/></svg><span>آدرس</span></div>' +
    '<svg id="flat" width="16" height="16"></svg>';
  prepareForImage(doc);
  const pin = doc.getElementById('pin') as unknown as SVGSVGElement;
  ['margin-top', 'margin-block-start', 'margin-bottom', 'margin-left', 'margin-right'].forEach(p =>
    expect(pin.style.getPropertyValue(p)).toBe('0px'),
  );
  const wrap = pin.parentElement as HTMLElement;
  expect(wrap.tagName).toBe('SPAN');
  expect(wrap.style.marginTop).toBe('4px');
  expect(wrap.style.flexShrink).toBe('0');
  expect(wrap.style.alignSelf).toBe('center');
  // an icon without a margin is left where it is
  expect(doc.getElementById('flat')!.parentElement).toBe(doc.body);
});

test('what is only for the downloaded file (the office number) is shown in the drawn copy', () => {
  const { prepareForImage } = jest.requireActual('./receiptShare');
  const doc = document.implementation.createHTMLDocument('x');
  doc.body.innerHTML = '<div class="hidden" data-export-only="true" id="p">تلفن مطب</div>';
  prepareForImage(doc);
  const el = doc.getElementById('p')!;
  expect(el.classList.contains('hidden')).toBe(false);
  expect(el.style.display).toBe('block');
});

test('«دانلود قبض» saves the ticket as a PDF sized to it', async () => {
  const save = jest.fn();
  const addImage = jest.fn();
  jest.doMock('jspdf', () => ({ jsPDF: jest.fn().mockImplementation(() => ({ addImage, save })) }));
  const { downloadReceipt } = jest.requireActual('./receiptShare');
  const RealImage = window.Image;
  (window as any).Image = class {
    naturalWidth = 390;
    naturalHeight = 780;
    onload: any;
    set src(_v: string) {
      setTimeout(() => this.onload(), 0);
    }
  };
  const file = new File(['png'], 'x.png', { type: 'image/png' });
  const ok = await downloadReceipt(document.body, 'ghabz-nobat-1', Promise.resolve(file));
  (window as any).Image = RealImage;
  expect(ok).toBe(true);
  expect(save).toHaveBeenCalledWith('ghabz-nobat-1.pdf');
  expect(addImage.mock.calls[0][4]).toBe(300);
  expect(addImage.mock.calls[0][5]).toBe(600);
});

test('text level with its icon: the fix targets only html2canvas\'s hidden measuring box (#2775)', () => {
  const { METRICS_FIX } = jest.requireActual('./receiptShare');
  expect(METRICS_FIX).toBe('body>div[style*="visibility: hidden"] img{display:inline-block!important}');
});

describe('sameOriginLivePhotos', () => {
  const { sameOriginLivePhotos } = jest.requireActual('./receiptShare');
  it('points a cross-origin photo at the same-origin route before drawing, and restores it after', async () => {
    const box = document.createElement('div');
    box.innerHTML = '<img src="https://pic.paziresh24.com/api/image/5050715?p=thumb" srcset="x 1x"><img src="/local.png">';
    const [photo, local] = Array.from(box.querySelectorAll('img')) as HTMLImageElement[];
    (photo as any).decode = () => Promise.resolve();
    const restore = await sameOriginLivePhotos(box);
    expect(photo.getAttribute('src')).toContain('/_next/image?url=');
    expect(photo.hasAttribute('srcset')).toBe(false);
    expect(photo.dataset.exportSwap).toBe('true');
    expect(local.getAttribute('src')).toBe('/local.png');
    restore();
    expect(photo.getAttribute('src')).toBe('https://pic.paziresh24.com/api/image/5050715?p=thumb');
    expect(photo.getAttribute('srcset')).toBe('x 1x');
    expect(photo.dataset.exportSwap).toBeUndefined();
  });
});
