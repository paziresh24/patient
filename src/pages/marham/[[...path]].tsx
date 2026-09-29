/**
 * paziresh24.com/marham
 *
 * Shows the existing Marham site full-screen. Marham keeps its own address,
 * login, and pages. We do not add the site header here, because Marham already
 * has one and a second bar would cover it.
 */
import { buildMarhamEmbedSrc, marhamShellHrefFromEmbed } from '@/modules/marham/embedSrc';
import type { GetServerSideProps, NextPage } from 'next';
import Head from 'next/head';
import { useEffect, useState } from 'react';

type Props = {
  embedSrc: string;
};

const MarhamPage: NextPage<Props> = ({ embedSrc }) => {
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== 'https://marham.paziresh24.com') return;
      const data = event.data as { source?: unknown; path?: unknown; search?: unknown };
      if (!data || data.source !== 'marham-embed' || typeof data.path !== 'string') return;
      const next = marhamShellHrefFromEmbed(data.path, typeof data.search === 'string' ? data.search : '');
      if (!next) return;
      const current = `${window.location.pathname}${window.location.search}`;
      if (current === next) return;
      window.history.replaceState(window.history.state, '', next);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  return (
    <>
      <Head>
        <title>مرهم | پذیرش۲۴</title>
        <meta name="robots" content="noindex,nofollow" />
      </Head>
      <div className="fixed inset-0 z-0 bg-white">
        {!loaded && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-white text-sm">
            در حال بارگذاری مرهم…
          </div>
        )}
        <iframe title="مرهم" src={embedSrc} onLoad={() => setLoaded(true)} className="h-full w-full border-0" />
      </div>
    </>
  );
};

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const path = ctx.params?.path;
  const pathParam = Array.isArray(path) ? path : typeof path === 'string' ? path : undefined;

  return {
    props: {
      embedSrc: buildMarhamEmbedSrc(pathParam, ctx.query),
    },
  };
};

export default MarhamPage;
