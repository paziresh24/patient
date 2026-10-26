import { create } from 'zustand';

/** Which «حساب کاربری» the payment settings screens work on (the pushed form screens read it too). */
export const usePaymentAccountStore = create<{ uniqueid: string | null; select: (uniqueid: string | null) => void }>(set => ({
  uniqueid: null,
  select: uniqueid => set({ uniqueid }),
}));
