import { splunkInstance } from '@/common/services/splunk';
import { ReactNode, useEffect, useRef } from 'react';
import { LANDING_CONFIG_VERSION } from './landingContent';
import { LandingArm } from './landingVariant';

/** Which arm and landing an event belongs to; sent with every event of this module. */
export type LandingCtx = { variant: LandingArm; template: string; city: string };

export const track = (type: string, event: Record<string, unknown>) =>
  splunkInstance('search').sendEvent({ group: 'search_landing', type, event: { config_version: LANDING_CONFIG_VERSION, ...event } });

/** `landing_block_impression`: at least half of the block on screen for one second, once. */
export const Impression = ({
  ctx,
  blockId,
  position,
  children,
}: {
  ctx: LandingCtx;
  blockId: string;
  position: number;
  children: ReactNode;
}) => {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          timer = setTimeout(() => {
            track('landing_block_impression', { ...ctx, block_id: blockId, position });
            observer.disconnect();
          }, 1000);
        } else if (timer) clearTimeout(timer);
      },
      { threshold: 0.5 },
    );
    observer.observe(node);
    return () => {
      if (timer) clearTimeout(timer);
      observer.disconnect();
    };
  }, [blockId, position]); // eslint-disable-line react-hooks/exhaustive-deps
  return <div ref={ref}>{children}</div>;
};
