import { VardastWorkflowAppPopupAction } from '@/modules/hami/apis/parseVardastActions';

export const buildVardastActionFrameQueries = ({
  chatId,
  action,
  appointmentId,
  origin,
}: {
  chatId: string;
  action: VardastWorkflowAppPopupAction;
  appointmentId?: string;
  origin?: string;
}): Record<string, string> => {
  const resolvedAppointmentId = action.parameters?.appointment_id || appointmentId;

  return {
    'hami.chat_id': chatId,
    'open_from': 'vardast',
    ...(resolvedAppointmentId ? { appointment_id: resolvedAppointmentId, bookingId: resolvedAppointmentId } : {}),
    ...(origin ? { hostOrigin: origin } : {}),
    ...action.parameters,
  };
};
