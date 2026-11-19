/* The bridge plus GrowthBook's React provider (the island had it around everything) for the lazy Plasmic subtrees —
 * the city picker and instant results. The suggestion request does not need it (leanBridge.tsx alone). §۳.۲۸ */
import { GrowthBookProvider } from '@growthbook/growthbook-react';
import { ReactNode } from 'react';
import { growthbook } from '@/common/growthbook/client';
import { LeanBridge } from './leanBridge';

export const LeanBridgeWithGrowthbook = ({ children }: { children: ReactNode }) => (
  <LeanBridge>
    <GrowthBookProvider growthbook={growthbook}>{children}</GrowthBookProvider>
  </LeanBridge>
);
