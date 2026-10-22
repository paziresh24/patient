export const MARHAM_SERVICE_ID = 36;
export const QUICK_CHAT_DEPARTMENT_ID = 9;

export function getTicketServiceId(ticket) {
  return ticket?.service?.id ?? ticket?.service_id ?? null;
}

export function isMarhamTicket(ticket) {
  return Number(getTicketServiceId(ticket)) === MARHAM_SERVICE_ID;
}

export function isQuickChatTicket(ticket) {
  if (isMarhamTicket(ticket)) return false;
  return Number(ticket?.to_department?.id) === QUICK_CHAT_DEPARTMENT_ID;
}

export function isTicketAssigneeViewer(ticket, currentUserRemoteId) {
  if (!ticket || currentUserRemoteId == null || ticket?.assignee?.remote_id == null) return false;
  return Number(ticket.assignee.remote_id) === Number(currentUserRemoteId);
}
