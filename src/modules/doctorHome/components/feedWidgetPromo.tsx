import classNames from '@/common/utils/classNames';
import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { DsButton, DsCard, ds } from '../designSystem';
import { appWidgetStatus } from '../utils/nativePush';
import { dsFocusRing } from '../utils/a11y';

const DISMISS_KEY = 'p24-widget-promo-dismissed';

/** A tiny home screen: the app's widget on it, so the card shows what it offers before any word is read. */
const MiniHome = () => (
  <div
    aria-hidden
    className="flex h-[64px] w-[64px] shrink-0 flex-col justify-center gap-1 rounded-[14px] bg-gradient-to-br from-[#d9c7a3] via-[#c2a35f] to-[#4a5a92] p-1.5"
  >
    <div className="rounded-[6px] bg-white px-1.5 py-1">
      <div className="flex items-center gap-0.5">
        <img src="/favicon.ico" alt="" className="h-[7px] w-[7px] rounded-full" />
        <span className="h-[3px] w-5 rounded-full bg-slate-300" />
      </div>
      <div className="mt-1 h-[5px] w-7 rounded-full bg-slate-700" />
    </div>
    <div className="flex items-center gap-1 rounded-full bg-white px-1.5 py-[3px]">
      <img src="/favicon.ico" alt="" className="h-[7px] w-[7px] rounded-full" />
      <span className="h-[3px] flex-1 rounded-full bg-slate-300" />
    </div>
  </div>
);

/**
 * Doctor home: invites a doctor whose app can add a home-screen widget to pick one (/_/widgets/). Shown only inside
 * an app build that reported on launch that its launcher can add a widget and that none is placed yet; closing it
 * hides it on this phone. Once a widget is placed, the app's next launch says so and the card is gone for good.
 */
export const FeedWidgetPromo = () => {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const { canPin, placed } = appWidgetStatus();
    let dismissed = false;
    try {
      dismissed = window.localStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      // private mode: shown again next time
    }
    setShow(canPin && !placed && !dismissed);
  }, []);
  if (!show) return null;

  const dismiss = () => {
    setShow(false);
    try {
      window.localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // private mode
    }
  };

  return (
    <DsCard padding="none" className="relative" ariaLabel="ویجت پذیرش۲۴">
      <div dir="rtl" data-preview="doctor-home-widget-promo" className="flex items-center gap-3 p-4 pe-11">
        <MiniHome />
        <div className="min-w-0 flex-1">
          <p className={ds.type.cardTitleSemibold}>نوبت‌ها روی صفحهٔ اصلی گوشی</p>
          <p className={classNames(ds.type.caption, 'mt-1 leading-5')}>
            با ویجت پذیرش۲۴، نوبت‌ها و پیام‌های تازه را بدون باز کردن اپ ببینید.
          </p>
          <DsButton href="/_/widgets/" variant="ghost" className="mt-3 h-9 min-h-[2.25rem]">
            انتخاب ویجت
          </DsButton>
        </div>
      </div>
      <button
        type="button"
        onClick={dismiss}
        aria-label="بستن"
        className={classNames('absolute end-2 top-2 flex h-8 w-8 items-center justify-center rounded-full text-slate-400 active:bg-slate-100', dsFocusRing)}
      >
        <X size={16} aria-hidden />
      </button>
    </DsCard>
  );
};

export default FeedWidgetPromo;
