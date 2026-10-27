import axios from 'axios';

const PIC_UPLOAD_URL = 'https://pic.paziresh24.com/api/upload';
const ACCEPTED_TYPES = /^image\/(png|jpe?g|webp)$/i;

/** Largest file we even try to open; a phone photo is 3–8 MB, anything above this is not a photo of a face. */
export const MAX_PICKED_IMAGE_BYTES = 15 * 1024 * 1024;
/** What goes to the server: a square, small enough for the site and the app to load instantly. */
export const PROFILE_IMAGE_SIZE = 800;
const PROFILE_IMAGE_MAX_BYTES = 350 * 1024;

export type PickError = 'type' | 'size';

export const checkPickedImage = (file: File): PickError | null => {
  if (!ACCEPTED_TYPES.test(file.type)) return 'type';
  if (file.size > MAX_PICKED_IMAGE_BYTES) return 'size';
  return null;
};

export type CropState = {
  /** Zoom on top of "cover" (1 = the shorter side fills the frame). */
  zoom: number;
  /** Image centre relative to the frame centre, in frame units (frame = 1). */
  x: number;
  y: number;
};

/** The image rectangle (frame = 1×1) for a crop state; used by both the preview and the export. */
export const imageRect = (naturalWidth: number, naturalHeight: number, { zoom, x, y }: CropState) => {
  const cover = Math.max(1 / naturalWidth, 1 / naturalHeight);
  const width = naturalWidth * cover * zoom;
  const height = naturalHeight * cover * zoom;
  return { width, height, left: 0.5 + x - width / 2, top: 0.5 + y - height / 2 };
};

/** Keeps the frame fully covered by the image so no empty edge is ever exported. */
export const clampCrop = (naturalWidth: number, naturalHeight: number, state: CropState): CropState => {
  const zoom = Math.min(Math.max(state.zoom, 1), 5);
  const { width, height } = imageRect(naturalWidth, naturalHeight, { ...state, zoom });
  const maxX = Math.max(0, (width - 1) / 2);
  const maxY = Math.max(0, (height - 1) / 2);
  return { zoom, x: Math.min(maxX, Math.max(-maxX, state.x)), y: Math.min(maxY, Math.max(-maxY, state.y)) };
};

const toBlob = (canvas: HTMLCanvasElement, quality: number) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('encode'))), 'image/jpeg', quality),
  );

/** Renders the framed area as a square JPEG and steps the quality down until it is small. */
export const exportCrop = async (image: HTMLImageElement, state: CropState): Promise<File> => {
  const rect = imageRect(image.naturalWidth, image.naturalHeight, state);
  const canvas = document.createElement('canvas');
  canvas.width = PROFILE_IMAGE_SIZE;
  canvas.height = PROFILE_IMAGE_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, PROFILE_IMAGE_SIZE, PROFILE_IMAGE_SIZE);
  ctx.drawImage(
    image,
    rect.left * PROFILE_IMAGE_SIZE,
    rect.top * PROFILE_IMAGE_SIZE,
    rect.width * PROFILE_IMAGE_SIZE,
    rect.height * PROFILE_IMAGE_SIZE,
  );
  let quality = 0.9;
  let blob = await toBlob(canvas, quality);
  while (blob.size > PROFILE_IMAGE_MAX_BYTES && quality > 0.5) {
    quality -= 0.1;
    blob = await toBlob(canvas, quality);
  }
  return new File([blob], 'profile.jpg', { type: 'image/jpeg' });
};

export const uploadProfileImage = async (file: File): Promise<void> => {
  const form = new FormData();
  form.append('file', file);
  await axios.post(PIC_UPLOAD_URL, form, { withCredentials: true, timeout: 30_000 });
};
