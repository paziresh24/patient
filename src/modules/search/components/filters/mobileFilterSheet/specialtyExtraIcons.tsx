import type { ComponentType, ReactElement } from 'react';

/** What an outline glyph accepts: the same props as a lucide icon, so lucide glyphs and the ones below are interchangeable. */
export type OutlineGlyph = ComponentType<{ size?: number | string; strokeWidth?: number | string; className?: string }>;

type Props = { size?: number | string; strokeWidth?: number | string; className?: string };

/**
 * Glyphs lucide does not have (virus, stomach, male/female sign, head with circuit, speech bubble, joint). They are NOT drawn by us:
 * the paths are copied unchanged from established open icon sets with the same outline look as lucide, all MIT licensed:
 *  - Tabler Icons (https://tabler.io/icons): virus, gender-bigender
 *  - Phosphor Icons (https://phosphoricons.com): head-circuit, chat-circle-text
 *  - IconOven (https://iconoven.com): stomach
 *  - Health Icons (https://healthicons.org, public domain): joints-outline
 */
const stroke =
  (viewBox: string, body: ReactElement, defaultWidth: number): OutlineGlyph =>
  ({ size = 24, strokeWidth, className }: Props) =>
    (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox={viewBox}
        width={size}
        height={size}
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth ?? defaultWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className}
      >
        {body}
      </svg>
    );

const filled =
  (viewBox: string, d: string): OutlineGlyph =>
  ({ size = 24, className }: Props) =>
    (
      <svg xmlns="http://www.w3.org/2000/svg" viewBox={viewBox} width={size} height={size} fill="currentColor" className={className}>
        <path d={d} fillRule="evenodd" clipRule="evenodd" />
      </svg>
    );

export const VirusIcon = stroke(
  '0 0 24 24',
  <path d="M7 12a5 5 0 1 0 10 0a5 5 0 1 0-10 0m5-5V3m-1 0h2m2.536 5.464l2.828-2.828m-.707-.707l1.414 1.414M17 12h4m0-1v2m-5.465 2.536l2.829 2.828m.707-.707l-1.414 1.414M12 17v4m1 0h-2m-2.535-5.464l-2.829 2.828m.707.707L4.93 17.657M7 12H3m0 1v-2m5.464-2.536L5.636 5.636m-.707.707L6.343 4.93" />,
  1.8,
);

export const GenderBigenderIcon = stroke('0 0 24 24', <path d="M7 11a4 4 0 1 0 8 0a4 4 0 1 0-8 0m12-8l-5 5m1-5h4v4m-8 9v6m-3-3h6" />, 1.8);

export const StomachIcon = stroke(
  '0 0 24 24',
  <>
    <path d="M14.5 2.75v3.5c0 .8.5 1.25 1.25 1.5c2.5.75 4.5 2.75 4.5 6c0 4.25-3.75 7.5-8.5 7.5c-3 0-5.5-1.25-7-3.25c-.75-1-.5-2.25.5-2.75s2-.25 2.75.5c1 1 2.25 1.5 3.75 1.25c2-.35 3-2 2.25-3.75c-.5-1.25-1.75-1.5-2.75-1.75C10 11.2 9.5 10.25 9.5 9.25v-6.5Z" />
    <path d="M15 10.75c1.5.75 2.5 2.25 2.25 4" />
  </>,
  1.6,
);

export const HeadCircuitIcon = filled(
  '0 0 256 256',
  'M192.5 171.47a88.34 88.34 0 0 0 31.5-69.54c-1-45.71-37.61-83.4-83.24-85.8A88 88 0 0 0 48 102l-22.45 43.18c-.09.18-.18.36-.26.54a16 16 0 0 0 7.55 20.62l.25.11L56 176.94V208a16 16 0 0 0 16 16h48a8 8 0 0 0 0-16H72v-36.19a8 8 0 0 0-4.67-7.28L40 152l23.07-44.34A7.9 7.9 0 0 0 64 104a72 72 0 0 1 56-70.21v15.59a24 24 0 1 0 16 0V32c1.3 0 2.6 0 3.9.1A72.26 72.26 0 0 1 203.84 80H184a8 8 0 0 0-6.15 2.88l-25.51 30.62a24.06 24.06 0 1 0 12.28 10.25L187.75 96h19.79q.36 3.12.44 6.3a72.26 72.26 0 0 1-28.78 59.3a8 8 0 0 0-3.14 7.39l8 64a8 8 0 0 0 7.93 7a8 8 0 0 0 1-.06a8 8 0 0 0 6.95-8.93ZM128 80a8 8 0 1 1 8-8a8 8 0 0 1-8 8m16 64a8 8 0 1 1 8-8a8 8 0 0 1-8 8',
);

export const ChatCircleTextIcon = filled(
  '0 0 256 256',
  'M168 112a8 8 0 0 1-8 8H96a8 8 0 0 1 0-16h64a8 8 0 0 1 8 8m-8 24H96a8 8 0 0 0 0 16h64a8 8 0 0 0 0-16m72-8a104 104 0 0 1-152.88 91.82l-34.05 11.35a16 16 0 0 1-20.24-20.24l11.35-34.05A104 104 0 1 1 232 128m-16 0a88 88 0 1 0-164.19 44.06a8 8 0 0 1 .66 6.54L40 216l37.4-12.47a7.9 7.9 0 0 1 2.53-.42a8 8 0 0 1 4 1.08A88 88 0 0 0 216 128',
);


export const JointIcon = filled(
  '0 0 48 48',
  'M20 4a1 1 0 0 1 1 1v8.343a5 5 0 0 1-1.465 3.536l-.503.504a2.287 2.287 0 0 0 2.64 3.663l.242-.121a4.66 4.66 0 0 1 4.171 0l.243.12a2.287 2.287 0 0 0 2.64-3.662l-.503-.504A5 5 0 0 1 27 13.343V5a1 1 0 1 1 2 0v1.704C36.509 8.87 42 15.794 42 24s-5.491 15.13-13 17.297V43a1 1 0 1 1-2 0v-8.343a5 5 0 0 1 1.465-3.536l.503-.504a2.287 2.287 0 0 0-2.64-3.663l-.242.121a4.66 4.66 0 0 1-4.171 0l-.243-.12a2.287 2.287 0 0 0-2.64 3.662l.503.504A5 5 0 0 1 21 34.657V43a1 1 0 1 1-2 0v-1.703C11.491 39.13 6 32.207 6 24c0-8.206 5.491-15.13 13-17.296V5a1 1 0 0 1 1-1m-1 4.797C12.612 10.897 8 16.91 8 24s4.612 13.104 11 15.203v-4.546a3 3 0 0 0-.879-2.121l-.504-.504a4.288 4.288 0 0 1 4.95-6.867l.242.121c.75.375 1.632.375 2.382 0l.242-.12a4.288 4.288 0 0 1 4.95 6.866l-.504.504a3 3 0 0 0-.879 2.12v4.547c6.388-2.1 11-8.113 11-15.203S35.388 10.896 29 8.797v4.546a3 3 0 0 0 .879 2.121l.504.504a4.288 4.288 0 0 1-4.95 6.867l-.242-.121a2.66 2.66 0 0 0-2.382 0l-.242.12a4.288 4.288 0 0 1-4.95-6.866l.504-.504a3 3 0 0 0 .879-2.12z',
);
