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

test('the copy keeps text level with its icon (img inline-block, html2canvas #2775)', () => {
  const { prepareForImage } = jest.requireActual('./receiptShare');
  const doc = document.implementation.createHTMLDocument('x');
  prepareForImage(doc);
  expect(doc.head.textContent).toContain('img{display:inline-block!important}');
});
