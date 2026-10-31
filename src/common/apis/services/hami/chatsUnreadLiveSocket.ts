import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { chatsUnreadCountQueryKey } from './chatsUnreadCount';

const HAMI_WS_URL = 'wss://hami-back.paziresh24.com/ws';
const HEARTBEAT_INTERVAL_MS = 25000;

/**
 * Live push for the chats-unread badge (hami/hami-backend!169's `unread_count_update`).
 * Only connects while `enabled` (login + mobile, same gate as the polling fallback in
 * `useChatsUnreadCount`) AND the tab is actually visible — closed on hide, reopened on
 * show. This keeps the open-socket cost limited to active, logged-in, visible sessions,
 * never the site's full (mostly anonymous) traffic.
 *
 * Unlike Hami's own wsShared.js this never subscribes to a ticket; it only listens for
 * the targeted unread-count push for this user's remote_id (session cookie on the WS
 * handshake — no ticket content ever reaches this socket).
 *
 * The polling fallback stays authoritative: a dropped or failed socket just means the
 * badge waits for the next two-minute poll, same as before this existed.
 */
export const useChatsUnreadLiveSocket = (enabled: boolean) => {
  const queryClient = useQueryClient();
  const wsRef = useRef<WebSocket | null>(null);
  const heartbeatRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return undefined;

    const disconnect = () => {
      if (heartbeatRef.current) {
        clearInterval(heartbeatRef.current);
        heartbeatRef.current = null;
      }
      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch {
          // ignore
        }
        wsRef.current = null;
      }
    };

    const connect = () => {
      if (document.visibilityState !== 'visible' || wsRef.current) return;
      const socket = new WebSocket(HAMI_WS_URL);
      wsRef.current = socket;

      socket.onopen = () => {
        heartbeatRef.current = setInterval(() => {
          if (socket.readyState === WebSocket.OPEN) {
            try {
              socket.send(JSON.stringify({ type: 'heartbeat' }));
            } catch {
              // ignore
            }
          }
        }, HEARTBEAT_INTERVAL_MS);
      };

      socket.onmessage = event => {
        try {
          const data = JSON.parse(event.data);
          if (data?.type === 'unread_count_update') {
            const total = Number(data.total);
            if (Number.isFinite(total)) {
              queryClient.setQueryData(chatsUnreadCountQueryKey, Math.max(0, total));
            }
          }
        } catch {
          // ignore malformed frames
        }
      };

      const onSocketClosed = () => {
        if (heartbeatRef.current) {
          clearInterval(heartbeatRef.current);
          heartbeatRef.current = null;
        }
        if (wsRef.current === socket) wsRef.current = null;
      };
      socket.onclose = onSocketClosed;
      socket.onerror = onSocketClosed;
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') connect();
      else disconnect();
    };

    connect();
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      disconnect();
    };
  }, [enabled, queryClient]);
};
