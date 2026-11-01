import { useEffect, useRef } from 'react';
import { useMyPatients } from '../../myPatientsContext';

/**
 * A boolean flow state (insurance picker, OTP …) shown as a URL screen: opening pushes the screen,
 * the screen's back arrow just clears the state (which pops it), Android back clears the state too.
 */
export function useScreenBridge(open: boolean, onClose: () => void, id: string, param: string) {
  const { screen, openScreen, closeScreen } = useMyPatients();
  const prevOpen = useRef(false);
  const prevScreen = useRef(screen);
  const latestClose = useRef(onClose);
  latestClose.current = onClose;

  useEffect(() => {
    if (open && !prevOpen.current && screen !== id) openScreen(id, param);
    if (!open && prevOpen.current && screen === id) closeScreen();
    prevOpen.current = open;
    // react to the flag only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (prevScreen.current === id && screen !== id && prevOpen.current) latestClose.current();
    prevScreen.current = screen;
  }, [screen, id]);
}
