import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import '../utils/settingsSyncHandlers';
import { startSettingsSync, useSettingsSyncStore } from '../utils/settingsSync';

/**
 * Mounted once at the app root: sends the settings changes the doctor made (also the ones a refresh or a closed tab
 * left behind), whichever page is open, and says so while any is still on its way.
 */
export const SettingsSyncRunner = () => {
  const queryClient = useQueryClient();
  const count = useSettingsSyncStore(state => state.ops.length + state.extra);
  const retrying = useSettingsSyncStore(state => state.retrying);

  useEffect(() => startSettingsSync(queryClient), [queryClient]);
  useEffect(() => {
    // The appointment-SMS changes keep their own list; loading its module resumes whatever it still holds.
    try {
      const waiting = window.localStorage.getItem('p24-sms-outbox');
      if (waiting && waiting.length > 2) void import('./profileSettings/AppointmentSms');
    } catch {
      // storage unavailable
    }
  }, []);

  if (!count) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+84px)] z-[90] flex justify-center px-4"
    >
      <span className="flex items-center gap-2 rounded-full bg-[#222]/90 px-3.5 py-2 text-[12.5px] text-white shadow-lg">
        <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/80 border-t-transparent" aria-hidden />
        {retrying ? 'اتصال ضعیف است؛ تغییرات شما دوباره تلاش می‌شود' : 'در حال اعمال تغییرات…'}
      </span>
    </div>
  );
};

export default SettingsSyncRunner;
