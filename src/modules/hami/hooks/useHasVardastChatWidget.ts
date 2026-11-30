import { useGetWidgets } from '@/modules/hamdast/apis/widgets';
import { deriveVardastActionsFromWidgets } from '@/modules/hami/apis/parseVardastActions';
import { useMemo } from 'react';

export const hasVardastChatWidget = (widgets?: any[]) =>
  widgets?.some((widget: any) => widget.placement?.includes('vardast::CHAT')) ?? false;

export const useHasVardastChatWidget = (userId?: string | number, enabled = true) => {
  const widgetsQuery = useGetWidgets({ user_id: String(userId) }, { enabled: !!userId && enabled, staleTime: 0 });
  const widgets = widgetsQuery.data?.data;
  const instantActions = useMemo(() => deriveVardastActionsFromWidgets(widgets), [widgets]);

  return {
    hasChatWidget: hasVardastChatWidget(widgets),
    instantActions,
    isLoading: widgetsQuery.isLoading,
    isFetched: widgetsQuery.isFetched,
  };
};
