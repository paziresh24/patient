// Lazy: the sheet is closed on almost every page view; loaded on first open / first idle. docs/performance.md §۳.۲۶
import Modal from '@/common/components/atom/modal/lazyModal';
import useModal from '@/common/hooks/useModal';
import dynamic from 'next/dynamic';
import { useEffect, useRef } from 'react';
import { useLoginModalContext } from '../context/loginModal';
const LoginForm = dynamic(() => import('./loginForm'));
import { useRouter } from 'next/router';
import { useLoginKeyboardFix } from '../hooks/useLoginKeyboardFix';


export const LoginModal = () => {
  const { loginModalState, handleOpenLoginModal } = useLoginModalContext();
  const { handleOpen, handleClose, modalProps } = useModal();
  const { pathname } = useRouter()
  const { enabled: keyboardFix } = useLoginKeyboardFix();

  useEffect(() => {
    if (loginModalState.state) handleOpen();
    if (!loginModalState.state) handleClose();
  }, [loginModalState]);

  // Close on navigation — not on mount: the provider mounts this lazily, already open (context/loginModal.tsx), and a
  // close here would cancel the open above in the same commit.
  const mountedPath = useRef(pathname);
  useEffect(() => {
    if (mountedPath.current === pathname) return;
    mountedPath.current = pathname;
    handleClose();
  }, [pathname]);

  return (
    <Modal name="login-modal"
      repositionInputs={keyboardFix}
      {...modalProps}
      onClose={() => {
        if (loginModalState.closable) {
          handleOpenLoginModal({
            ...loginModalState,
            state: false,
          });
          handleClose();
          loginModalState?.onClose?.();
        }
      }}
      noHeader
    >
      <LoginForm
        title={loginModalState.title}
        description={loginModalState.description}
        postLogin={userInfo => {
          handleOpenLoginModal({ state: false });
          loginModalState.postLogin && loginModalState.postLogin(userInfo);
        }}
      />
    </Modal>
  );
};
