import { fromBrowserPath } from "../utils/hamiPaths";
import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  clearPendingShare,
  dispatchShareTargetApply,
  getPendingShare,
  initNativeShareTargetListener,
  initPwaShareTargetListener,
} from "../utils/shareTarget";

function routeIncomingShare(navigate, payload) {
  const openTicketId = getOpenChatTicketId(fromBrowserPath(window.location.pathname));
  if (openTicketId) {
    dispatchShareTargetApply(openTicketId, payload);
    clearPendingShare();
    return;
  }
  navigate("/chats", { replace: false });
}

function getOpenChatTicketId(pathname) {
  const match = String(pathname || "").match(/^\/chats\/([^/]+)/);
  return match ? match[1] : null;
}

export default function ShareTargetListener() {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    let nativeListener = null;
    let removePwaListener = null;
    let disposed = false;

    const onReceived = (payload) => {
      routeIncomingShare(navigate, payload);
    };

    initNativeShareTargetListener(onReceived)
      .then((handle) => {
        if (disposed) {
          handle?.remove?.();
          return;
        }
        nativeListener = handle;
      })
      .catch((err) => {
        console.error("Native share target listener failed:", err);
      });

    removePwaListener = initPwaShareTargetListener(onReceived);

    return () => {
      disposed = true;
      nativeListener?.remove?.();
      removePwaListener?.();
    };
  }, [navigate]);

  useEffect(() => {
    const openTicketId = getOpenChatTicketId(location.pathname);
    const pending = getPendingShare();
    if (!openTicketId || !pending) return;
    dispatchShareTargetApply(openTicketId, pending);
    clearPendingShare();
  }, [location.pathname]);

  return null;
}
