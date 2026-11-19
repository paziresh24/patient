/** The lab home's search box island: the same `Suggestion` (native box) `/` renders, with the few providers it reads. */
import { growthbook } from '@/common/growthbook/client';
import useResponsive from '@/common/hooks/useResponsive';
import classNames from '@/common/utils/classNames';
import { LoginModalProvider } from '@/modules/login/context/loginModal';
import Suggestion from '@/modules/search/view/suggestion';
import { GrowthBookProvider } from '@growthbook/growthbook-react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

const SearchIsland = ({ onReady }: { onReady?: () => void }) => {
  const [queryClient] = useState(
    () => new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: false, networkMode: 'always' } } }),
  );
  const { isMobile } = useResponsive();
  const [defaultInputValue, setDefaultInputValue] = useState('');
  useEffect(() => {
    onReady?.();
  }, []);
  return (
    <QueryClientProvider client={queryClient}>
      <GrowthBookProvider growthbook={growthbook}>
        <LoginModalProvider>
          <Suggestion
            searchHint="home"
            showPlasmicSuggestion
            defaultInputValue={defaultInputValue}
            setDefaultInputValue={setDefaultInputValue}
            className={classNames('!p-0', {
              '[&>div]:border-2 [&>div]:rounded-lg [&>div>div>div]:rounded-lg  [&>div>div>div>div>div>div]:rounded-none [&>div>div>div]:border-0  [&>div]:border-primary':
                isMobile,
            })}
          />
        </LoginModalProvider>
      </GrowthBookProvider>
    </QueryClientProvider>
  );
};

export default SearchIsland;
