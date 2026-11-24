import { create } from 'zustand';
import type { MyWidgetSubscription } from './api';

/** Which subscription the cancel sheet is asking about; any of the three places opens the one sheet. */
interface CancelSheetStore {
  target: MyWidgetSubscription | null;
  ask: (sub: MyWidgetSubscription) => void;
  close: () => void;
}

export const useWidgetSubscriptionCancelStore = create<CancelSheetStore>(set => ({
  target: null,
  ask: sub => set({ target: sub }),
  close: () => set({ target: null }),
}));
