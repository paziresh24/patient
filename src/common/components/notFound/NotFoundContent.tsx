import Button from '@/common/components/atom/button';
import ChevronIcon from '@/common/components/icons/chevron';
import { HomeIcon } from '@/common/components/icons/home';
import { getNavigationContext } from '@/common/analytics/sessionContext';
import { useRouter } from 'next/router';
import { useEffect } from 'react';
import { backTarget, NOT_FOUND_HOME } from './backTarget';
import { describeClick, NotFoundSource, sendNotFoundEvent } from './notFoundEvents';

export const NOT_FOUND_TITLE = 'صفحه یافت نشد';
export const NOT_FOUND_MESSAGE = 'متاسفیم، اما صفحه‌ای که دنبال آن هستید وجود ندارد.';

/**
 * The site's 404: big red status, a title, one line, and two ways out — «صفحه اصلی» (the search page) and
 * «بازگشت به صفحه قبل» (history back only when the previous page is ours; otherwise the search page).
 * No «تلاش مجدد»: a missing page does not come back by retrying.
 */
export const NotFoundContent = ({
  status = 404,
  title = NOT_FOUND_TITLE,
  message = NOT_FOUND_MESSAGE,
  source,
  extra,
}: {
  status?: number;
  title?: string;
  message?: string;
  source: NotFoundSource;
  /** Extra Splunk fields (e.g. the profile slug). */
  extra?: Record<string, unknown>;
}) => {
  const router = useRouter();

  useEffect(() => {
    sendNotFoundEvent('view', source, status, extra);
    const onClick = (e: MouseEvent) => {
      const hit = describeClick(e.target);
      if (hit) sendNotFoundEvent('click', source, status, { ...extra, ...hit });
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
    // one view per page; `extra` is a fresh object every render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, status, router.asPath]);

  const goHome = () => router.push(NOT_FOUND_HOME);

  const goBack = () => {
    const nav = getNavigationContext() as { nav_type?: string; prev_path?: string };
    const where = backTarget({
      navType: nav.nav_type,
      prevPath: nav.prev_path,
      referrer: document.referrer,
      host: window.location.host,
      historyLength: window.history.length,
    });
    if (where === 'history') router.back();
    else router.push(NOT_FOUND_HOME);
  };

  return (
    <div data-not-found="" className="flex flex-col items-center justify-center flex-grow bg-gray-100 text-center px-6 py-16">
      <h1 className="text-6xl font-bold text-red-600">{status}</h1>
      <h2 className="text-3xl font-semibold mt-4">{title}</h2>
      <p className="text-lg text-gray-600 mt-2">{message}</p>
      <div className="flex flex-wrap justify-center gap-3 mt-6">
        <Button
          data-nf-action="home"
          className="min-w-[10rem] shadow-md shadow-primary/20"
          icon={<HomeIcon width={20} height={20} />}
          onClick={goHome}
        >
          صفحه اصلی
        </Button>
        <Button data-nf-action="back" variant="secondary" className="min-w-[10rem] bg-white" onClick={goBack}>
          بازگشت به صفحه قبل
          {/* after the text, i.e. on the left in RTL, pointing left */}
          <ChevronIcon dir="left" />
        </Button>
      </div>
    </div>
  );
};

export default NotFoundContent;
