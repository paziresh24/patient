import { createPortal } from "react-dom";
import ModalScrollRegion from "./ModalScrollRegion";
import cn from "@/common/utils/classNames";

/**
 * Full-screen overlay sheet matching chat-lifecycle modal shell.
 */
export default function AppSheetModal({
  open,
  onClose,
  header = null,
  footer = null,
  children,
  className = "",
  zIndex = 4200,
}) {
  if (!open) return null;

  const node = (
    <div
      className="asm-overlay fixed inset-0 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-[2px] min-[560px]:items-center min-[560px]:p-5"
      style={{ zIndex }}
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className={cn(
          "asm-sheet flex max-h-[min(92dvh,760px)] w-[min(480px,100%)] flex-col overflow-hidden rounded-t-[20px] bg-white px-4 pt-4 text-slate-900 shadow-[0_-8px_40px_rgba(15,23,42,0.18)] min-[560px]:rounded-[18px] min-[560px]:px-5 min-[560px]:pt-[18px] min-[560px]:shadow-[0_20px_50px_rgba(15,23,42,0.2)]",
          className
        )}
        dir="rtl"
        onClick={(e) => e.stopPropagation()}
      >
        {header}
        <ModalScrollRegion className="asm-sheet__scroll">{children}</ModalScrollRegion>
        {footer}
      </div>
    </div>
  );

  if (typeof document === "undefined") return node;
  return createPortal(node, document.body);
}
