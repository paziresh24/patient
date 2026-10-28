import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import '../utils/settingsSyncHandlers';
import { startSettingsSync } from '../utils/settingsSync';
import { startSmsSync } from '../utils/smsSync';

/**
 * Mounted once at the app root: sends the settings changes the doctor made (also the ones a refresh or a closed tab
 * left behind) whichever page is open.
 */
export const SettingsSyncRunner = () => {
  const queryClient = useQueryClient();

  useEffect(() => startSettingsSync(queryClient), [queryClient]);
  // The appointment-SMS switches keep their own wanted state (utils/smsSync); finish whatever is still waiting.
  useEffect(() => startSmsSync(queryClient), [queryClient]);

  // Nothing on screen: every change already shows as done; this only finishes it in the background.
  return null;
};

export default SettingsSyncRunner;
