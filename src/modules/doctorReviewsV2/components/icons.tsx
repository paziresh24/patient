import type { SVGProps } from 'react';

const base = (size: number): SVGProps<SVGSVGElement> => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
});

export const StarIcon = ({ size = 14 }: { size?: number }) => (
  <svg {...base(size)} fill="currentColor">
    <path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1L12 2z" />
  </svg>
);

export const MessageIcon = ({ size = 22 }: { size?: number }) => (
  <svg {...base(size)}>
    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
  </svg>
);

export const VideoIcon = ({ size = 16 }: { size?: number }) => (
  <svg {...base(size)}>
    <rect x="3" y="6" width="13" height="12" rx="2" />
    <path d="m16 10 5-3v10l-5-3z" />
  </svg>
);

export const BuildingIcon = ({ size = 16 }: { size?: number }) => (
  <svg {...base(size)}>
    <path d="M3 21h18M5 21V8l7-4 7 4v13" />
    <path d="M10 21v-5h4v5M9 11h6" />
  </svg>
);

export const ChevronDownIcon = ({ size = 20 }: { size?: number }) => (
  <svg {...base(size)}>
    <path d="m6 9 6 6 6-6" />
  </svg>
);

export const FilterIcon = ({ size = 20 }: { size?: number }) => (
  <svg {...base(size)}>
    <path d="M4 6h16M7 12h10M10 18h4" />
  </svg>
);

export const TickIcon = ({ size = 18 }: { size?: number }) => (
  <svg {...base(size)} strokeWidth={2.5}>
    <path d="m5 12 5 5 9-10" />
  </svg>
);

export const DotsIcon = ({ size = 20 }: { size?: number }) => (
  <svg {...base(size)} fill="currentColor" stroke="none">
    <circle cx="12" cy="5" r="1.8" />
    <circle cx="12" cy="12" r="1.8" />
    <circle cx="12" cy="19" r="1.8" />
  </svg>
);

export const UserIcon = ({ size = 26 }: { size?: number }) => (
  <svg {...base(size)} fill="currentColor" stroke="none">
    <circle cx="12" cy="8" r="4" />
    <path d="M4 21c0-4.2 3.6-6.8 8-6.8s8 2.6 8 6.8z" />
  </svg>
);

export const ClockIcon = ({ size = 14 }: { size?: number }) => (
  <svg {...base(size)}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </svg>
);

export const EyeOffIcon = ({ size = 14 }: { size?: number }) => (
  <svg {...base(size)}>
    <path d="M3 3l18 18" />
    <path d="M10.6 6.2A10 10 0 0 1 12 6c5 0 8.5 4 9.5 6-.4.8-1.2 2-2.4 3.1M6.5 7.6C4.3 9 2.9 11 2.5 12c1 2 4.5 6 9.5 6 1.3 0 2.5-.3 3.5-.7" />
    <path d="M9.9 10a3 3 0 0 0 4.1 4.1" />
  </svg>
);
