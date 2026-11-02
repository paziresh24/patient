import AppBar from '@/common/components/layouts/appBar';
import { SETTINGS_PAGE_BG, SettingsBarActionHost } from '@/common/components/settings/settingsList';
import classNames from '@/common/utils/classNames';
import { ReactNode, useState } from 'react';

/** Telegram-style pushed screen with the app's shared AppBar; covers the bottom nav. */
export const SettingsSubScreen = ({ title, onBack, children }: { title: string; onBack: () => void; children: ReactNode }) => {
  // Telegram/Eitaa (measured on the phone): the bar has the page colour at rest and turns white only once content scrolls under it.
  const [scrolled, setScrolled] = useState(false);
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onScroll={event => setScrolled(event.currentTarget.scrollTop > 2)}
      className={classNames(
        'fixed inset-0 z-50 flex flex-col overflow-y-auto overscroll-contain animate-[profileScreenIn_220ms_cubic-bezier(0.2,0,0,1)]',
        SETTINGS_PAGE_BG,
      )}
    >
      <SettingsBarActionHost
        renderBar={done => (
          <AppBar
            title={title}
            backButton
            onBackClick={onBack}
            notification={false}
            largeTitle
            className={classNames(
              'shrink-0 !shadow-none transition-colors duration-150',
              scrolled ? '!bg-white shadow-[0_1px_0_rgba(0,0,0,0.06)]' : '!bg-[#F2F2F2]',
            )}
            actionButton={done}
          />
        )}
      >
        <div className="mx-auto flex w-full max-w-lg flex-1 flex-col px-3 pb-6 pt-1">{children}</div>
      </SettingsBarActionHost>
    </div>
  );
};
