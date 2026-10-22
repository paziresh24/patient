/**
 * Imperative confirm / alert dialogs (what @mantine/modals used to give the messenger), on the
 * site's Modal and Button atoms. Callers keep the same calls:
 *   openConfirmModal({ title, children, labels, confirmProps, closeOnConfirm, onConfirm, onCancel })
 *   modals.open({ title, children }), modals.closeAll(), showAlert({ title, message })
 */
import { createRoot } from "react-dom/client";
import Modal from "@/common/components/atom/modal";
import Button from "@/common/components/atom/button";
import { showErrorToast } from "./notifications";

const open = new Map();
let seq = 0;

function render(id) {
  const entry = open.get(id);
  if (!entry) return;
  entry.root.render(entry.view(() => close(id)));
}

function close(id) {
  const entry = open.get(id);
  if (!entry) return;
  open.delete(id);
  entry.root.render(null);
  // unmount after the closing animation
  setTimeout(() => {
    entry.root.unmount();
    entry.host.remove();
  }, 400);
}

function mount(view) {
  const id = `hami-modal-${++seq}`;
  const host = document.createElement("div");
  host.setAttribute("data-hami-modal", id);
  document.body.appendChild(host);
  open.set(id, { host, root: createRoot(host), view });
  render(id);
  return id;
}

export const modals = {
  open({ title, children, withCloseButton = true }) {
    return mount((onClose) => (
      <Modal isOpen onClose={onClose} title={title} noHeader={!withCloseButton && !title} bindHistory={false}>
        <div dir="rtl">{children}</div>
      </Modal>
    ));
  },
  close: (id) => close(id),
  closeAll: () => [...open.keys()].forEach(close),
};

export function openConfirmModal({
  title,
  children,
  labels = { confirm: "تأیید", cancel: "انصراف" },
  confirmProps,
  closeOnConfirm = true,
  onConfirm,
  onCancel,
}) {
  const danger = confirmProps?.color === "red";
  return mount((onClose) => (
    <Modal
      isOpen
      title={title}
      bindHistory={false}
      onClose={() => {
        onCancel?.();
        onClose();
      }}
    >
      <div dir="rtl" className="flex flex-col gap-4 pb-2">
        <div className="text-sm leading-7 text-slate-700">{children}</div>
        <div className="flex gap-2">
          <Button
            block
            theme={danger ? "error" : "simple"}
            onClick={async () => {
              await onConfirm?.();
              if (closeOnConfirm) onClose();
            }}
          >
            {labels.confirm}
          </Button>
          <Button
            block
            variant="secondary"
            onClick={() => {
              onCancel?.();
              onClose();
            }}
          >
            {labels.cancel}
          </Button>
        </div>
      </div>
    </Modal>
  ));
}

/** Replacement for alert(): errors are a short toast, anything else a small dialog. */
export function showAlert({ title = "توجه", message }) {
  if (title === "خطا" && typeof message === "string") return showErrorToast(message);
  return modals.open({ title, children: message });
}
