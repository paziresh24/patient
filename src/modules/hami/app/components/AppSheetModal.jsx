import { useId } from "react";
import Modal from "@/common/components/atom/modal";
import classNames from "@/common/utils/classNames";
import { SETTINGS_PAGE_BG } from "@/common/components/settings/settingsList";
import ModalScrollRegion from "./ModalScrollRegion";

/**
 * Sheet built on the site's `Modal` atom (bottom sheet on phones, centered dialog on desktop).
 * Props API is unchanged; `zIndex` is accepted but ignored — the site Modal owns stacking.
 * The sheet unmounts its content when closed (callers rely on state reset).
 * `grouped`: the settings look — grey ground with white SettingsSection cards.
 */
export default function AppSheetModal({
  open,
  onClose,
  header = null,
  footer = null,
  children,
  className = "",
  grouped = false,
  // eslint-disable-next-line no-unused-vars
  zIndex,
}) {
  const uid = useId();
  if (!open) return null;

  return (
    <Modal
      isOpen
      onClose={() => onClose?.()}
      noHeader
      noLine
      name={`asm-${uid.replace(/:/g, "")}`}
      className={classNames(grouped && SETTINGS_PAGE_BG, className)}
      bodyClassName="!p-0 flex min-h-0 flex-col overflow-hidden"
    >
      <div
        className={classNames("asm-sheet flex max-h-[min(88dvh,760px)] min-h-0 flex-col px-4 pt-1", grouped && "asm-sheet--grouped")}
        dir="rtl"
      >
        {header}
        <ModalScrollRegion className="asm-sheet__scroll">{children}</ModalScrollRegion>
        {footer}
      </div>
    </Modal>
  );
}
