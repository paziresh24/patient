import { useCallback, useEffect, useState } from "react";

/**
 * وردست (دستیار پزشک) مال سایت پذیرش۲۴ است که حامی را داخل iframe باز می‌کند.
 * حامی می‌پرسد «وردست هست؟»، سایت جواب می‌دهد، و با زدن دکمه‌ی سربرگ، سایت پنل را باز می‌کند.
 * وقتی سایت این پرسش را بگیرد، زبانه‌ی کناری خودش را پنهان می‌کند.
 *
 * دکمه فقط وقتی دیده می‌شود که هم سایت بگوید وردست هست، و هم خودِ همدست بگوید
 * بیننده ویجتی با جای «vardast::CHAT» نصب دارد (قانونِ صاحبِ وردست).
 * تا جوابِ همدست نیامده دکمه پنهان است و جواب کش نمی‌شود.
 */
const PARENT_ORIGIN = "https://www.paziresh24.com";
const WIDGETS_URL = "https://hamdast.paziresh24.com/api/v1/widgets/";
const CHAT_PLACEMENT = "vardast::CHAT";

function inIframe() {
  try {
    return typeof window !== "undefined" && window.self !== window.top;
  } catch {
    return true;
  }
}

export function useVardastBridge(viewerRemoteId) {
  const [parentAvailable, setParentAvailable] = useState(false);
  const [hasChatWidget, setHasChatWidget] = useState(false);
  const [label, setLabel] = useState("وردست");

  useEffect(() => {
    if (!inIframe()) return undefined;
    const onMessage = (event) => {
      if (event.origin !== PARENT_ORIGIN || event.source !== window.parent) return;
      if (event.data?.type !== "hami:vardast-available") return;
      setParentAvailable(!!event.data.available);
      if (event.data.label) setLabel(String(event.data.label));
    };
    window.addEventListener("message", onMessage);
    window.parent.postMessage({ type: "hami:vardast-query" }, PARENT_ORIGIN);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  useEffect(() => {
    setHasChatWidget(false);
    if (!inIframe() || viewerRemoteId == null) return undefined;
    const controller = new AbortController();
    fetch(`${WIDGETS_URL}?user_id=${encodeURIComponent(viewerRemoteId)}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : []))
      .then((widgets) => {
        const ok =
          Array.isArray(widgets) &&
          widgets.some((w) => Array.isArray(w?.placement) && w.placement.includes(CHAT_PLACEMENT));
        setHasChatWidget(ok);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [viewerRemoteId]);

  const open = useCallback(() => {
    if (inIframe()) window.parent.postMessage({ type: "hami:vardast-open" }, PARENT_ORIGIN);
  }, []);

  return { available: parentAvailable && hasChatWidget, label, open };
}
