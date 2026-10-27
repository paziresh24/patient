import { Minus, Plus } from 'lucide-react';
import { PointerEvent, useEffect, useRef, useState } from 'react';
import { toast } from 'react-hot-toast';
import { clampCrop, CropState, exportCrop, imageRect } from '../../utils/profileImage';

type Props = {
  file: File;
  onCancel: () => void;
  /** Gets the cropped square; the sheet closes at once and the caller shows/uploads it. */
  onDone: (cropped: File) => void;
};

const FRAME = 280;

/** Full-screen crop: drag to move, pinch / buttons / slider to zoom. The circle is what the avatar will show. */
export const AvatarCropSheet = ({ file, onCancel, onDone }: Props) => {
  const [url, setUrl] = useState('');
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [crop, setCrop] = useState<CropState>({ zoom: 1, x: 0, y: 0 });
  const [busy, setBusy] = useState(false);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinchStart = useRef<{ distance: number; zoom: number } | null>(null);

  useEffect(() => {
    // A stale load (React's double effect in dev, or a new file) must never close the sheet.
    let stale = false;
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    const img = new Image();
    img.onload = () => {
      if (!stale) setImage(img);
    };
    img.onerror = () => {
      if (stale) return;
      toast.error('این عکس باز نشد؛ عکس دیگری انتخاب کنید');
      onCancel();
    };
    img.src = objectUrl;
    return () => {
      stale = true;
      URL.revokeObjectURL(objectUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file]);

  const update = (next: CropState) => image && setCrop(clampCrop(image.naturalWidth, image.naturalHeight, next));

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = Array.from(pointers.current.values());
      pinchStart.current = { distance: Math.hypot(a.x - b.x, a.y - b.y), zoom: crop.zoom };
    }
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const previous = pointers.current.get(event.pointerId);
    if (!previous) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.current.size === 2 && pinchStart.current) {
      const [a, b] = Array.from(pointers.current.values());
      update({ ...crop, zoom: (pinchStart.current.zoom * Math.hypot(a.x - b.x, a.y - b.y)) / pinchStart.current.distance });
      return;
    }
    update({ ...crop, x: crop.x + (event.clientX - previous.x) / FRAME, y: crop.y + (event.clientY - previous.y) / FRAME });
  };
  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    pointers.current.delete(event.pointerId);
    pinchStart.current = null;
  };

  const confirm = async () => {
    if (!image || busy) return;
    setBusy(true);
    try {
      onDone(await exportCrop(image, crop));
    } catch {
      setBusy(false);
    }
  };

  const rect = image ? imageRect(image.naturalWidth, image.naturalHeight, crop) : null;

  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-black text-white" role="dialog" aria-label="ویرایش عکس پروفایل">
      <div className="flex h-14 items-center justify-between px-4">
        <button type="button" onClick={onCancel} className="text-[15px]">
          انصراف
        </button>
        <span className="text-[16px] font-semibold">ویرایش عکس</span>
        <button type="button" onClick={confirm} disabled={!image || busy} className="text-[15px] font-semibold text-sky-400 disabled:opacity-50">
          تأیید
        </button>
      </div>

      <div className="flex flex-1 items-center justify-center">
        <div
          className="relative touch-none overflow-hidden bg-neutral-900"
          style={{ width: FRAME, height: FRAME }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onWheel={event => update({ ...crop, zoom: crop.zoom * (event.deltaY < 0 ? 1.08 : 0.92) })}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {rect && (
            <img
              src={url}
              alt=""
              draggable={false}
              className="pointer-events-none absolute max-w-none select-none"
              style={{ width: rect.width * FRAME, height: rect.height * FRAME, left: rect.left * FRAME, top: rect.top * FRAME }}
            />
          )}
          <div className="pointer-events-none absolute inset-0 rounded-full shadow-[0_0_0_999px_rgba(0,0,0,0.55)] ring-2 ring-white/80" />
        </div>
      </div>

      <div className="flex items-center gap-3 px-8 pb-10" dir="ltr">
        <Minus size={18} aria-hidden />
        <input
          type="range"
          min={1}
          max={5}
          step={0.01}
          value={crop.zoom}
          onChange={event => update({ ...crop, zoom: Number(event.target.value) })}
          className="flex-1"
          aria-label="بزرگ‌نمایی"
        />
        <Plus size={18} aria-hidden />
      </div>
    </div>
  );
};

export default AvatarCropSheet;
