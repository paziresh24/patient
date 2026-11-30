import { fetchHamiVardastActions } from '@/modules/hami/apis/fetchVardastActions';
import {
  areVardastActionsEqual,
  resolveEffectiveVardastActions,
  VardastWorkflowAppPopupAction,
} from '@/modules/hami/apis/parseVardastActions';
import { prefetchVardastActionEmbeds } from '@/modules/hami/utils/prefetchVardastActionEmbed';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

const EMPTY_ACTIONS: VardastWorkflowAppPopupAction[] = [];

export const useHamiVardastActions = (
  chatId: string | null,
  isOpen: boolean,
  enabled = true,
  fallbackActions: VardastWorkflowAppPopupAction[] = EMPTY_ACTIONS,
) => {
  const queryClient = useQueryClient();
  const [fetchedActions, setFetchedActions] = useState<VardastWorkflowAppPopupAction[]>([]);
  const [appointmentId, setAppointmentId] = useState<string | undefined>();
  const runSeqRef = useRef(0);
  const isOpenRef = useRef(isOpen);
  isOpenRef.current = isOpen;
  const prevIsOpenRef = useRef(isOpen);

  const fetchActions = useCallback(
    async (id: string) => {
      const runSeq = ++runSeqRef.current;
      const isCancelled = () => runSeq !== runSeqRef.current;

      try {
        const result = await fetchHamiVardastActions(id);
        if (isCancelled()) return;

        setFetchedActions(prev => (areVardastActionsEqual(prev, result.actions) ? prev : result.actions));
        setAppointmentId(result.appointmentId);
        prefetchVardastActionEmbeds(queryClient, result.actions);
      } catch (error) {
        if (isCancelled()) return;
        console.error('Failed to fetch hami vardast actions', error);
      }
    },
    [queryClient],
  );

  useEffect(() => {
    prevIsOpenRef.current = isOpenRef.current;
    runSeqRef.current += 1;

    if (!chatId || !enabled) {
      setFetchedActions([]);
      setAppointmentId(undefined);
      return;
    }

    setFetchedActions([]);
    setAppointmentId(undefined);
    fetchActions(chatId);
  }, [chatId, enabled, fetchActions]);

  useEffect(() => {
    const wasOpen = prevIsOpenRef.current;
    prevIsOpenRef.current = isOpen;

    if (isOpen && !wasOpen && chatId && enabled) {
      fetchActions(chatId);
    }
  }, [isOpen, chatId, enabled, fetchActions]);

  const actions = useMemo(
    () => (enabled && chatId ? resolveEffectiveVardastActions(fetchedActions, fallbackActions) : EMPTY_ACTIONS),
    [enabled, chatId, fetchedActions, fallbackActions],
  );

  useEffect(() => {
    if (actions.length > 0) {
      prefetchVardastActionEmbeds(queryClient, actions);
    }
  }, [actions, queryClient]);

  return { actions, appointmentId };
};
