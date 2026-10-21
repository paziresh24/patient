import type { GetServerSideProps } from 'next';

/** Old address of the queue checkout (shipped 2026-10-18) — the code name «جاباز» is no longer in the URL. */
export const getServerSideProps: GetServerSideProps = async ({ resolvedUrl }) => ({
  redirect: { destination: resolvedUrl.replace(/^\/jabaz\//, '/booking-queue/'), permanent: false },
});

const JabazOldCheckoutRedirect = () => null;
export default JabazOldCheckoutRedirect;
