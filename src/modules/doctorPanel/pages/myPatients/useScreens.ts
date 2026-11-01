import { useCallback, useState } from 'react';

type Entry = { id: string; param: string | null };

/**
 * Sheets/modals of the page (patient info, add flow, stats ...). Plain in-memory stack: nelson opens all of them
 * as in-page sheets, so nothing is written to the URL; each sheet binds the browser Back button itself (Modal).
 */
export function useScreens() {
  const [stack, setStack] = useState<Entry[]>([]);
  const top = stack[stack.length - 1] ?? null;

  const openScreen = useCallback((id: string, param?: string | number) => {
    setStack(prev => [...prev, { id, param: param != null ? String(param) : null }]);
  }, []);

  /** replace the current sheet (a step of the same flow); null clears everything */
  const replaceScreen = useCallback((id: string | null, param?: string | number) => {
    setStack(prev => (id ? [...prev.slice(0, -1), { id, param: param != null ? String(param) : null }] : []));
  }, []);

  const closeScreen = useCallback(() => setStack(prev => prev.slice(0, -1)), []);
  const closeAllScreens = useCallback(() => setStack([]), []);

  return { screen: top?.id ?? null, screenParam: top?.param ?? null, openScreen, replaceScreen, closeScreen, closeAllScreens };
}
