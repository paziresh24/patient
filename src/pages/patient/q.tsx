import type { GetServerSideProps } from 'next';

/**
 * «دبّه» short link for the queue's SMS: `paziresh24.com/patient/q` → «نوبت‌های من» with `?dabbeh=1`, so the
 * queue card shows even on a device that never saw the seat (modules/dabbeh/rollout.ts). A short address
 * keeps each SMS a part shorter (Persian SMS are billed per 67 characters). Nothing is rendered here.
 */
export const getServerSideProps: GetServerSideProps = async () => ({
  redirect: { destination: '/patient/appointments/?dabbeh=1', permanent: false },
});

const DabbehShortLink = () => null;

export default DabbehShortLink;
