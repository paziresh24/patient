import type { SVGProps } from 'react';

const paths = {
  chat: 'M8.5 19H8c-4 0-6-1-6-6V8c0-4 2-6 6-6h8c4 0 6 2 6 6v5c0 4-2 6-6 6h-.5c-.31 0-.61.15-.8.4l-1.5 2c-.66.88-1.74.88-2.4 0l-1.5-2c-.16-.22-.53-.4-.8-.4ZM8 11h.01M12 11h.01M16 11h.01',
  hospital: 'M2 22h20M3 22V10c0-.61.29-1.19.77-1.57l7-5.45a2 2 0 0 1 2.46 0l7 5.44c.49.38.77.96.77 1.58v12M13 17h-2c-.83 0-1.5.67-1.5 1.5V22h5v-3.5c0-.83-.67-1.5-1.5-1.5ZM12 7.5v5M9.5 10h5',
  clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Zm-6.29 3.18-3.1-1.85c-.54-.32-.98-1.09-.98-1.72v-4.1',
  flash: 'M6.09 13.28h3.09v7.2c0 1.68.91 2.02 2.02.76l7.57-8.6c.93-1.05.54-1.92-.87-1.92h-3.09v-7.2c0-1.68-.91-2.02-2.02-.76l-7.57 8.6c-.92 1.06-.53 1.92.87 1.92Z',
  calendar: 'M8 2v3M16 2v3M3 9h18M21 8.5V17c0 3-1.5 5-5 5H8c-3.5 0-5-2-5-5V8.5c0-3 1.5-5 5-5h8c3.5 0 5 2 5 5Z',
  location: 'M12 13.43a3.12 3.12 0 1 0 0-6.24 3.12 3.12 0 0 0 0 6.24ZM3.62 8.49c1.97-8.66 14.8-8.65 16.76.01 1.15 5.08-2.01 9.38-4.78 12.04a5.193 5.193 0 0 1-7.21 0c-2.76-2.66-5.92-6.97-4.77-12.05Z',
  call: 'M22 17v3a2 2 0 0 1-2.18 2A19.8 19.8 0 0 1 3 5.18 2 2 0 0 1 5 3h3l2 5-2 2a16 16 0 0 0 6 6l2-2 6 3Z',
  star: 'm12 2.5 2.94 5.96 6.57.95-4.76 4.64 1.12 6.55L12 17.5l-5.87 3.1 1.12-6.55L2.49 9.41l6.57-.95L12 2.5Z',
};

/** One outline family for the app profile; decorative beside visible labels. */
export const ProfileIcon = ({ name, ...props }: SVGProps<SVGSVGElement> & { name: keyof typeof paths }) => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill={name === 'star' ? '#f5a524' : 'none'}
    stroke={name === 'star' ? 'none' : 'currentColor'} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"
    aria-hidden="true" {...props}>
    <path d={paths[name]} />
  </svg>
);
