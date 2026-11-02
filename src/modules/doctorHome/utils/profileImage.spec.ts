import { checkPickedImage, clampCrop, imageRect, MAX_PICKED_IMAGE_BYTES } from './profileImage';

describe('profile image', () => {
  it('rejects non-photos and huge files', () => {
    expect(checkPickedImage(new File(['x'], 'a.gif', { type: 'image/gif' }))).toBe('type');
    const big = new File(['x'], 'a.jpg', { type: 'image/jpeg' });
    Object.defineProperty(big, 'size', { value: MAX_PICKED_IMAGE_BYTES + 1 });
    expect(checkPickedImage(big)).toBe('size');
    expect(checkPickedImage(new File(['x'], 'a.png', { type: 'image/png' }))).toBeNull();
  });

  it('covers the frame at zoom 1 and never leaves an empty edge', () => {
    const rect = imageRect(2000, 1000, { zoom: 1, x: 0, y: 0 });
    expect(rect.height).toBeCloseTo(1);
    expect(rect.width).toBeCloseTo(2);
    const clamped = clampCrop(2000, 1000, { zoom: 1, x: 5, y: 5 });
    expect(clamped.x).toBeCloseTo(0.5);
    expect(clamped.y).toBe(0);
    expect(clampCrop(2000, 1000, { zoom: 0.2, x: 0, y: 0 }).zoom).toBe(1);
  });
});
