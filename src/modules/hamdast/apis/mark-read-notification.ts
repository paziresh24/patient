import { markInboxRead } from '@/common/apis/services/notifications/inbox';
import { useMutation } from '@tanstack/react-query';

export interface Params {
  id: string;
}

export const markAsRead = (params: Params) => markInboxRead(params.id);

export const useMarkAsRead = () => useMutation(markAsRead);
