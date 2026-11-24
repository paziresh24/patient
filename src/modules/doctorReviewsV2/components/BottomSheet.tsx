import { ReactNode, TouchEvent, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const DURATION_MS = 300;

/** Bottom sheet that slides up on open and back down on close (backdrop fades), closes with Escape or a tap outside. */
export const BottomSheet = ({ open, onClose, label, children, tall = false }: { open: boolean; onClose: () => void; label: string; children: ReactNode; tall?: boolean }) => {
  const [mounted, setMounted] = useState(open);
  const [shown, setShown] = useState(false);
  const [drag, setDrag] = useState(0);
  const startY = useRef<number | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  // pull down (from the top of the content) closes the sheet
  const onTouchStart = (event: TouchEvent) => {
    const target = event.target as HTMLElement;
    const atTop = !scrollRef.current || scrollRef.current.scrollTop <= 0;
    startY.current = atTop && !target.closest('textarea,input') ? event.touches[0].clientY : null;
  };
  const onTouchMove = (event: TouchEvent) => {
    if (startY.current == null) return;
    const dy = event.touches[0].clientY - startY.current;
    if (dy > 0 && (!scrollRef.current || scrollRef.current.scrollTop <= 0)) setDrag(dy);
    else if (drag !== 0) setDrag(0);
  };
  const onTouchEnd = () => {
    if (drag > 100) onClose();
    setDrag(0);
    startY.current = null;
  };

  useEffect(() => {
    if (open) {
      setMounted(true);
      const frame = requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)));
      return () => cancelAnimationFrame(frame);
    }
    setShown(false);
    setDrag(0);
    const timer = setTimeout(() => setMounted(false), DURATION_MS);
    return () => clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!mounted || typeof document === 'undefined') return null;

  return createPortal(
    <div className="fixed inset-0 z-[1000] flex items-end justify-center" dir="rtl" data-testid="bottom-sheet" data-open={shown}>
      <div
        className="absolute inset-0 bg-black/40 transition-opacity duration-300 motion-reduce:transition-none"
        style={{ opacity: shown ? 1 : 0 }}
        onClick={onClose}
        aria-hidden
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className={`relative flex w-full max-w-lg flex-col gap-4 rounded-t-[20px] bg-white px-4 pb-5 pt-3 ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none ${tall ? 'h-[90%]' : 'max-h-[90%]'} ${drag ? '' : 'transition-transform duration-300'}`}
        style={{ transform: shown ? `translateY(${drag}px)` : 'translateY(100%)' }}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
      >
        <span className="h-1 w-10 flex-none self-center rounded-full bg-[#e2e8f0]" aria-hidden />
        {tall ? (
          <div ref={scrollRef} className="-mx-4 min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {children}
          </div>
        ) : (
          children
        )}
      </div>
    </div>,
    document.body,
  );
};
