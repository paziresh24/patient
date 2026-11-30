import { useEffect } from 'react';

export const HAMDAST_CLOSE_MESSAGE_EVENT = 'HAMDAST_CLOSE';
export const HAMDAST_CLOSE_VARDAST_EVENT = 'hamdast:close-vardast';

const TRUSTED_PRESCRIPTION_ORIGIN_RE = /^https:\/\/([a-z0-9-]+\.)?(paziresh24\.com|p24cloud\.ir)$/i;

export const isPrescriptionCloseMessage = (messageEvent: Pick<MessageEvent, 'data' | 'origin'>) =>
  messageEvent.data?.source === 'p24-prescription' &&
  messageEvent.data?.type === 'rx.close' &&
  TRUSTED_PRESCRIPTION_ORIGIN_RE.test(messageEvent.origin || '');

export const dispatchHamdastCloseVardast = () => {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(HAMDAST_CLOSE_VARDAST_EVENT));
};

export const HamdastClose = ({ onClose, closeVardast = false }: { onClose?: () => void; closeVardast?: boolean }) => {
  useEffect(() => {
    const handleMessage = (messageEvent: MessageEvent) => {
      if (messageEvent.data?.hamdast?.event === HAMDAST_CLOSE_MESSAGE_EVENT) {
        onClose?.();

        if (closeVardast) {
          dispatchHamdastCloseVardast();
        }
        return;
      }

      if (isPrescriptionCloseMessage(messageEvent)) {
        onClose?.();
      }
    };

    window.addEventListener('message', handleMessage);

    return () => {
      window.removeEventListener('message', handleMessage);
    };
  }, [closeVardast, onClose]);

  return null;
};

export default HamdastClose;
