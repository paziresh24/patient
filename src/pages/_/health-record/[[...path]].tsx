import Loading from '@/common/components/atom/loading';
import { LayoutWithHeaderAndFooter } from '@/common/components/layouts/layoutWithHeaderAndFooter';
import Seo from '@/common/components/layouts/seo';
import { withCSR } from '@/common/hoc/withCsr';
import { withServerUtils } from '@/common/hoc/withServerUtils';
import classNames from '@/common/utils/classNames';
import { HAMI_ORIGIN } from '@/modules/hami/chatsRouting';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { useFeatureIsOn, useGrowthBook } from '@growthbook/growthbook-react';
import { useRouter } from 'next/router';
import { GetServerSidePropsContext } from 'next/types';
import { useEffect, useRef, useState } from 'react';

// پرونده‌ی سلامت فقط پشت بتا است (فلگ GrowthBook: health-record:beta).
export const HEALTH_RECORD_FLAG = 'health-record:beta';
const APP_BASE = '/_/health-record';
const HAMI_BASE = '/health-record';

const toHamiPath = (segments: string | string[] | undefined) => {
  const parts = Array.isArray(segments) ? segments : segments ? [segments] : [];
  return parts.length ? `${HAMI_BASE}/${parts.map(encodeURIComponent).join('/')}` : HAMI_BASE;
};

const toAppRoute = (hamiPath: string) => {
  if (!hamiPath.startsWith(HAMI_BASE)) return null;
  const rest = hamiPath.slice(HAMI_BASE.length);
  if (rest && !rest.startsWith('/')) return null;
  return `${APP_BASE}${rest}`;
};

export const HealthRecordPage = (props: any) => {
  const router = useRouter();
  const growthbook = useGrowthBook();
  const isEnabled = useFeatureIsOn(HEALTH_RECORD_FLAG);
  const userId = useUserInfoStore(state => state.info?.id);
  const isUserPending = useUserInfoStore(state => state.pending);
  // تصمیم فقط وقتی گرفته می‌شود که فلگ‌ها رسیده و user_id کاربر هم روی GrowthBook نشسته باشد،
  // وگرنه کاربرِ بتا پیش از رسیدنِ هویتش به /patient پرت می‌شود.
  const gbUserId = growthbook?.getAttributes()?.user_id;
  const isFlagReady = !!growthbook?.ready && !isUserPending && (!userId || String(gbUserId) === String(userId));
  const [isAppLoading, setIsAppLoading] = useState(true);
  const [iframeSrc, setIframeSrc] = useState<string | null>(null);
  const lastSyncedRouteRef = useRef<string | null>(null);
  const syncFromIframeRef = useRef(false);

  useEffect(() => {
    if (isFlagReady && !isEnabled) router.replace('/patient');
  }, [isFlagReady, isEnabled]);

  useEffect(() => {
    if (!router.isReady) return;
    lastSyncedRouteRef.current = router.asPath.split('?')[0];
    if (syncFromIframeRef.current) {
      syncFromIframeRef.current = false;
      return;
    }
    const next = `${HAMI_ORIGIN}${toHamiPath(router.query.path)}`;
    setIframeSrc(prev => (prev === next ? prev : next));
  }, [router.isReady, router.asPath]);

  useEffect(() => {
    const timeout = setTimeout(() => setIsAppLoading(false), 15000);
    return () => clearTimeout(timeout);
  }, []);

  useEffect(() => {
    if (!router.isReady) return;
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== HAMI_ORIGIN) return;
      if (event.data?.type !== 'IFRAME_URL_CHANGED' || !event.data?.url) return;
      let hamiPath: string;
      try {
        hamiPath = new URL(event.data.url, HAMI_ORIGIN).pathname;
      } catch {
        return;
      }
      const nextRoute = toAppRoute(hamiPath);
      if (!nextRoute || lastSyncedRouteRef.current === nextRoute) return;
      lastSyncedRouteRef.current = nextRoute;
      if (router.asPath.split('?')[0] === nextRoute) return;
      syncFromIframeRef.current = true;
      router.replace(nextRoute, undefined, { shallow: true, scroll: false });
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [router]);

  const canShow = isFlagReady && isEnabled && !!iframeSrc;

  return (
    <LayoutWithHeaderAndFooter
      {...props.config}
      shouldShowPromoteApp={false}
      showFooter={false}
      showHeader={false}
      showBottomNavigation={false}
      className="!h-svh !min-h-svh !max-h-svh:"
    >
      <Seo title="پرونده‌ی سلامت" noIndex />
      <div className="relative flex md:h-[calc(100vh-80px)] h-full w-full flex-grow flex-col items-center justify-center overflow-y-auto">
        {(!canShow || isAppLoading) && <Loading />}
        {canShow && (
          <iframe
            onLoad={() => setIsAppLoading(false)}
            className={classNames('h-full w-full flex-grow', { hidden: isAppLoading })}
            allow="camera; fullscreen; clipboard-write;"
            sandbox="allow-forms allow-modals allow-downloads allow-popups allow-popups-to-escape-sandbox allow-same-origin allow-scripts allow-top-navigation-by-user-activation"
            src={iframeSrc!}
          />
        )}
      </div>
    </LayoutWithHeaderAndFooter>
  );
};

const legacyGetServerSideProps = withCSR(
  withServerUtils(async (context: GetServerSidePropsContext) => {
    return { props: { query: context.query } };
  }),
);

// خودِ پرونده‌ی سلامت حالا صفحه‌ی بومی دارد؛ زیرمسیرها (که آنجا معادلی ندارند) هنوز iframe می‌مانند.
const NATIVE_ROUTE = '/_/chat-health-record';

export const getServerSideProps = async (context: GetServerSidePropsContext) => {
  const segments = context.query.path;
  const hasSubPath = Array.isArray(segments) ? segments.length > 0 : !!segments;
  if (!hasSubPath) {
    const queryIndex = context.resolvedUrl?.indexOf('?') ?? -1;
    const search = queryIndex >= 0 ? context.resolvedUrl.slice(queryIndex) : '';
    return { redirect: { destination: `${NATIVE_ROUTE}${search}`, permanent: false } };
  }
  return legacyGetServerSideProps(context);
};

export default HealthRecordPage;
