/**
 * Recent searches (Plasmic `RecentSearch`, read from localStorage on mount — the server draws its empty root) and,
 * for signed-in users, the corporate entry — the same components and order as today's home body. A tap on a
 * recent search puts it in the search box and opens the suggestions, as today (through the shared search store:
 * the box reads `userSearchValue` as its value, suggestion.tsx).
 */
import { Fragment2 } from '@/common/fragment/fragment2';
import { useSearchStore } from '@/modules/search/store/search';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { PlasmicRootProvider } from '@plasmicapp/react-web';
import dynamic from 'next/dynamic';
import { useMemo } from 'react';
import PlasmicRecentSearch from '../../../../.plasmic/plasmic/paziresh_24_search/PlasmicRecentSearch';

// «ویزیت آنلاین سازمانی»: signed-in users only, and it renders for one account (corporate/rollout.ts).
const CorporateHomeEntry = dynamic<{}>(() => import('@/modules/corporate/live').then(m => m.CorporateHomeEntry), { ssr: false });

export const pickRecentSearch = (value: any) => {
  const { setUserSearchValue, setIsOpenSuggestion } = useSearchStore.getState();
  setUserSearchValue(value?.name || value || '');
  setIsOpenSuggestion(true);
};

const RecentIsland = () => {
  const isLogin = useUserInfoStore(state => state.isLogin);
  const args = useMemo(() => ({ onClick: pickRecentSearch }), []);
  return (
    <>
      <div className="lg:w-[50rem] w-full">
        <PlasmicRootProvider disableLoadingBoundary>
          <Fragment2 Component={PlasmicRecentSearch} name="RecentSearch" args={args} />
        </PlasmicRootProvider>
      </div>
      {/* after the search history, not between it and the search box */}
      {isLogin && <CorporateHomeEntry />}
    </>
  );
};
export default RecentIsland;
