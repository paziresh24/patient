import { VardastWorkflowAppPopupAction } from '@/modules/hami/apis/parseVardastActions';
import { useHamiVardastActions } from '@/modules/hami/hooks/useHamiVardastActions';
import { useHamiVardastWorkflow } from '@/modules/hami/hooks/useHamiVardastWorkflow';
import { createContext, ReactNode, useContext, useMemo } from 'react';

type VardastWorkflowContextValue = ReturnType<typeof useHamiVardastWorkflow> & {
  actions: VardastWorkflowAppPopupAction[];
  actionsAppointmentId?: string;
};

const VardastWorkflowContext = createContext<VardastWorkflowContextValue | null>(null);

interface VardastWorkflowProviderProps {
  chatId: string | null;
  isOpen: boolean;
  enabled?: boolean;
  fallbackActions?: VardastWorkflowAppPopupAction[];
  children: ReactNode;
}

export const VardastWorkflowProvider = ({ chatId, isOpen, enabled = true, fallbackActions, children }: VardastWorkflowProviderProps) => {
  const workflow = useHamiVardastWorkflow(chatId, isOpen, enabled);
  const { actions, appointmentId: actionsAppointmentId } = useHamiVardastActions(chatId, isOpen, enabled, fallbackActions);

  const value = useMemo<VardastWorkflowContextValue>(
    () => ({
      ...workflow,
      actions,
      actionsAppointmentId,
    }),
    [workflow, actions, actionsAppointmentId],
  );

  return <VardastWorkflowContext.Provider value={value}>{children}</VardastWorkflowContext.Provider>;
};

export const useVardastWorkflow = () => {
  const context = useContext(VardastWorkflowContext);
  if (!context) {
    throw new Error('useVardastWorkflow must be used within VardastWorkflowProvider');
  }
  return context;
};
