import axios from 'axios';

const PIC_UPLOAD_URL = 'https://pic.paziresh24.com/api/upload';
const ACCEPTED_TYPES = /^image\/(png|jpe?g|webp)$/i;

/** Largest file we even try to open; a phone photo is 3–8 MB, anything above this is not a photo of a face. */
export const MAX_PICKED_IMAGE_BYTES = 15 * 1024 * 1024;
/** What goes to the server: the same limits as the profile editor (nelson-front, `profile` preset): 900px, 400 KB, quality 0.86 → 0.55. */
export const PROFILE_IMAGE_SIZE = 900;
const PROFILE_IMAGE_MAX_BYTES = 400 * 1024;
const PROFILE_IMAGE_START_QUALITY = 0.86;
const PROFILE_IMAGE_MIN_QUALITY = 0.55;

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
  let quality = PROFILE_IMAGE_START_QUALITY;
  let blob = await toBlob(canvas, quality);
  while (blob.size > PROFILE_IMAGE_MAX_BYTES && quality > PROFILE_IMAGE_MIN_QUALITY) {
    quality = Math.max(PROFILE_IMAGE_MIN_QUALITY, quality - 0.08);
    blob = await toBlob(canvas, quality);
  }
  return new File([blob], 'profile.jpg', { type: 'image/jpeg' });
};

export const uploadProfileImage = async (file: File): Promise<void> => {
  const form = new FormData();
  form.append('file', file);
  await axios.post(PIC_UPLOAD_URL, form, { withCredentials: true, timeout: 30_000 });
};

const PIC_DEFAULT_AVATAR_BYTES = '2099';

/**
 * The photo can change outside this page (the profile editor runs in an iframe), so the store's copy of the
 * photo URL goes stale. Gives the URL a new cache-bust so every avatar bound to it reloads — unless the
 * server only has its stock placeholder (same 2099-byte JPEG nelson-front checks), which stays as initials.
 */
export const freshPhotoUrl = async (userId: string | number): Promise<string | null> => {
  const url = `https://pic.paziresh24.com/api/image/${userId}?t=${Date.now()}`;
  try {
    const response = await fetch(url, { method: 'HEAD', credentials: 'omit' });
    if (!response.ok) return null;
    return response.headers.get('content-length') === PIC_DEFAULT_AVATAR_BYTES ? null : url;
  } catch {
    return null;
  }
};

/** A cheap fingerprint of the stored photo (changes whenever a new photo is uploaded). */
export const photoFingerprint = async (userId: string | number): Promise<string | null> => {
  try {
    const response = await fetch(`https://pic.paziresh24.com/api/image/${userId}?t=${Date.now()}`, { method: 'HEAD', credentials: 'omit', cache: 'no-store' });
    if (!response.ok) return null;
    return [response.headers.get('etag'), response.headers.get('last-modified'), response.headers.get('content-length')].join('|');
  } catch {
    return null;
  }
};
