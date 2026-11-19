import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { UserInfo } from '../store/userInfo';
import dynamic from 'next/dynamic';
// Lazy (lab-home spike): the modal's code (react-aria, vaul, spring…) is fetched the first time it opens.
const LoginModal = dynamic<{}>(() => import('../views/loginModal').then(m => m.LoginModal), { ssr: false });

interface State {
  state: boolean;
  title?: string;
  description?: string;
  closable?: boolean;
  onClose?: () => void;
  postLogin?: (userInfo: UserInfo) => void;
}

export type TodoContextType = {
  loginModalState: State;
  handleOpenLoginModal: (state: State) => void;
};

const LoginModalContext = createContext<TodoContextType | null>(null);

const useLoginModalContext = () => {
  const context = useContext(LoginModalContext);
  if (!context) {
    throw new Error(`useLoginModalContext must be used within a LoginModalContext`);
  }

  return context;
};

const LoginModalProvider = ({ children }: any) => {
  const [loginModalState, setLoginModalState] = useState<State>({
    state: false,
    title: undefined,
    description: undefined,
    closable: true,
    onClose: () => {
      return;
    },
  });

  // Stable identities: this context feeds AuthGlobalContext's Plasmic actions, so a fresh
  // function/value here used to re-render every Plasmic component on every app render
  // (docs/performance.md §۳.۵).
  const handleOpenLoginModal = useCallback((state: State) => {
    setLoginModalState({ ...state, closable: state.closable ?? true });
  }, []);
  const value = useMemo(() => ({ loginModalState, handleOpenLoginModal }), [loginModalState, handleOpenLoginModal]);
  const [used, setUsed] = useState(false);
  if (loginModalState.state && !used) setUsed(true);

  return (
    <LoginModalContext.Provider value={value}>
      {children}
      {used && <LoginModal />}
    </LoginModalContext.Provider>
  );
};

export { useLoginModalContext, LoginModalProvider };
