import useLockScroll from '@/common/hooks/useLockScroll';
import { GlobalActionsProvider } from '@plasmicapp/host';
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ComponentType } from 'react';
import type { HamdastAppsSelectorModalProps } from './apps-selector-modal-view';

export interface HamdastApp {
  app_key: string;
  title: string;
  subtitle: string;
  icon: string;
  link: string;
  category: {
    key: string;
    title: string;
  };
  badges: any[];
  gradual_release: boolean;
  functions: string[];
}

export interface CustomApp {
  app_key: string;
  title: string;
  subtitle?: string;
  icon?: string;
  link?: string;
  category?: {
    key: string;
    title: string;
  };
  [key: string]: any;
}

export interface HamdastAppsSelectorOpenOptions {
  openInModal?: boolean;
  chatId?: string;
}

export interface HamdastAppsSelectorModalRef {
  open: (
    appKeys?: string[],
    customApps?: CustomApp[],
    title?: string,
    categoryKey?: string,
    options?: HamdastAppsSelectorOpenOptions,
  ) => void;
  close: () => void;
}

const HamdastAppsSelectorModalContext = createContext<React.RefObject<HamdastAppsSelectorModalRef> | null>(null);

export const useHamdastAppsSelectorModal = () => {
  const ref = useContext(HamdastAppsSelectorModalContext);
  return ref;
};

interface HamdastAppsSelectorModalProviderProps {
  children: React.ReactNode;
  onAppSelect?: (app: HamdastApp | CustomApp) => void;
}

/**
 * Sits in the Plasmic global contexts of every page, while the selector is opened only from the messenger's
 * assistant and from Studio pages («Open Modal»). So this provider is cheap and the selector itself
 * (./apps-selector-modal-view: list, Modal, Hamdast runtime) is loaded the first time it is opened.
 * `open` before that is kept and run as soon as the selector is there — the same call, a chunk later.
 * docs/performance.md §۳.۲۳
 */
type SelectorView = ComponentType<HamdastAppsSelectorModalProps & React.RefAttributes<HamdastAppsSelectorModalRef>>;
let selectorView: Promise<SelectorView> | null = null;
export const loadHamdastAppsSelector = () => {
  if (!selectorView) {
    selectorView = import('./apps-selector-modal-view')
      .then(m => m.HamdastAppsSelectorModal as SelectorView)
      .catch(error => {
        selectorView = null;
        throw error;
      });
  }
  return selectorView;
};

export const HamdastAppsSelectorModalProvider = ({ children, onAppSelect }: HamdastAppsSelectorModalProviderProps) => {
  const viewRef = useRef<HamdastAppsSelectorModalRef | null>(null);
  const queued = useRef<Array<(selector: HamdastAppsSelectorModalRef) => void>>([]);
  const [View, setView] = useState<SelectorView | null>(null);
  const { openScroll } = useLockScroll();

  const attach = useCallback((handle: HamdastAppsSelectorModalRef | null) => {
    viewRef.current = handle;
    if (!handle || queued.current.length === 0) return;
    const calls = queued.current;
    queued.current = [];
    calls.forEach(call => call(handle));
  }, []);

  // What useHamdastAppsSelectorModal() returns: a ref whose `current` always works (before, it was null until
  // the selector had mounted). Calls made before the selector has loaded run once it is there.
  const modalRef = useMemo<React.RefObject<HamdastAppsSelectorModalRef>>(
    () => ({
      current: {
        open: (...args: Parameters<HamdastAppsSelectorModalRef['open']>) => {
          if (viewRef.current) {
            viewRef.current.open(...args);
            return;
          }
          queued.current.push(selector => selector.open(...args));
          loadHamdastAppsSelector()
            .then(component => setView(() => component))
            .catch(() => {
              queued.current = [];
            });
        },
        close: () => {
          if (viewRef.current) {
            viewRef.current.close();
            return;
          }
          // Never opened yet: what the selector's own close (useModal.handleClose) did for a closed selector.
          if (document.querySelectorAll('#modal').length <= 1) openScroll();
        },
      },
    }),
    [openScroll],
  );

  const actions = useMemo(
    () => ({
      open: (appKeys?: string[], customApps?: CustomApp[], title?: string, category?: string, options?: HamdastAppsSelectorOpenOptions) => {
        modalRef.current?.open(appKeys, customApps, title, category, options);
      },
      close: () => {
        modalRef.current?.close();
      },
    }),
    [modalRef],
  );

  return (
    <HamdastAppsSelectorModalContext.Provider value={modalRef}>
      <GlobalActionsProvider contextName="HamdastAppsSelectorModalProvider" actions={actions}>
        {children}
        {View ? <View ref={attach} onAppSelect={onAppSelect} /> : null}
      </GlobalActionsProvider>
    </HamdastAppsSelectorModalContext.Provider>
  );
};

export const hamdastAppsSelectorModalMeta: any = {
  name: 'HamdastAppsSelectorModalProvider',
  displayName: 'Hamdast/AppsSelector',
  importPath: '@/modules/hamdast/components/apps-selector-modal',
  props: {
    onAppSelect: {
      type: 'eventHandler' as any,
      argTypes: [
        {
          name: 'app',
          type: 'object',
        },
      ],
    },
  },
  globalActions: {
    open: {
      displayName: 'Open Modal',
      parameters: [
        {
          name: 'appKeys',
          type: 'array' as any,
        },
        {
          name: 'customApps',
          type: 'object' as any,
        },
        {
          name: 'title',
          type: 'string' as any,
        },
        {
          name: 'categoryKey',
          type: 'string' as any,
        },
      ],
    },
    close: {
      displayName: 'Close Modal',
      parameters: [],
    },
  },
  providesData: false,
};
