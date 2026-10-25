import { useMemo } from "react";
import { useLocation } from "../../router";
import { getPageTransitionKey } from "../../motion/pageTransition";

/**
 * One wrapper per screen (list, chat and chat settings share one, so moving between them never
 * remounts). It has no enter animation: the screen takes its skeleton's place at once.
 */
export default function PageTransition({ children }) {
  const location = useLocation();
  const transitionKey = useMemo(() => getPageTransitionKey(location.pathname), [location.pathname]);

  return (
    <div key={transitionKey} className="motion-page">
      {children}
    </div>
  );
}
