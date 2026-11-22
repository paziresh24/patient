import { METRIKA_TAG_URL, trackMetrikaPage } from '@/common/services/metrika/metrika';
import { useRouter } from 'next/router';
import Script from 'next/script';
import { useEffect } from 'react';

/**
 * Yandex Metrika page views + the tag itself (see services/metrika/metrika.ts).
 * `ready` is the GTM gate from _app: tag.js is fetched no earlier than GTM is, and the page views queued
 * before that are replayed by it.
 */
export function MetrikaScript({ ready }: { ready: boolean }) {
  const router = useRouter();

  useEffect(() => {
    if (!router.isReady) return;
    trackMetrikaPage(router.pathname, window.location.href, document.referrer);
  }, [router.isReady]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onRoute = () => trackMetrikaPage(router.pathname, window.location.href);
    router.events.on('routeChangeComplete', onRoute);
    return () => router.events.off('routeChangeComplete', onRoute);
  }, [router]);

  if (!ready) return null;
  return <Script id="yandex-metrika" src={METRIKA_TAG_URL} strategy="lazyOnload" />;
}
