import { useState } from 'react';

type ModalProps = {
  isOpen: IsOpen;
  onClose: OnClose;
};

type HookProps = {
  onClose?: OnClose;
};

type OnClose = () => void;
type IsOpen = boolean;

/** Scroll lock and the browser Back button are handled by `Modal` itself (sheet + useSheetHistory). */
export const useModal = (props?: HookProps) => {
  const [isOpen, setIsOpen] = useState(false);

  const handleOpen = () => setIsOpen(true);
  const handleClose = () => setIsOpen(false);

  return {
    handleOpen,
    handleClose,
    modalProps: {
      isOpen: isOpen,
      onClose: () => {
        handleClose();
        props?.onClose?.();
      },
    } as ModalProps,
  };
};

export default useModal;
