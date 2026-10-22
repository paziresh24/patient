import { createPortal } from "react-dom";
import ModalScrollRegion from "./ModalScrollRegion";
import "../styles/app-sheet-modal.css";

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
      className="asm-overlay"
      style={{ zIndex }}
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className={`asm-sheet${className ? ` ${className}` : ""}`}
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
