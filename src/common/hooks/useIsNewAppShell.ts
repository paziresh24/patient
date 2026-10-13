import { useState } from 'react';
import { isNewAppShell } from '../utils/newAppShell';
import { useIsomorphicLayoutEffect } from './useIsomorphicLayoutEffect';

/** True inside the new Android app (version_code ≥ 9100); see utils/newAppShell. */
export const useIsNewAppShell = () => {
  // Server and hydration render false; the layout effect flips it before the browser paints.
  const [state, setState] = useState(false);

  useIsomorphicLayoutEffect(() => {
    setState(isNewAppShell());
  }, []);

  return state;
};

export default useIsNewAppShell;
