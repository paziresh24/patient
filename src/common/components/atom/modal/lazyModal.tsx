import { ComponentType, useEffect, useState } from 'react';
import type { ModalProps } from './modal';

/**
 * `Modal` for the hosts that sit in `_app` on every page (login sheet, app bridge, Hamdast app selector).
 * They are closed on almost every visit, and a closed `Modal` renders nothing — but statically imported it
 * brings the doctor-home bottom sheet (`DsDrawer`), vaul, react-spring and lucide-react into the first load
 * of every page. Here the real `Modal` is loaded when the host first opens (and warmed on the first idle
 * moment, so in practice it is already there), and from then on it stays mounted exactly as before.
 *
 * Same sequence the real `Modal` always saw: it mounts closed, and opens on the next commit — so the
 * opening animation, the `?sheets=` history entry and the scroll lock run unchanged.
 * docs/performance.md §۳.۲۶
 */
type ModalModule = typeof import('./modal');

let loaded: ComponentType<ModalProps> | null = null;
let loading: Promise<ComponentType<ModalProps>> | null = null;

export const loadModal = () => {
  if (!loading) {
    loading = import('./modal')
      .then((m: ModalModule) => {
        loaded = m.default;
        return m.default;
      })
      .catch(error => {
        loading = null;
        throw error;
      });
  }
  return loading;
};

let warmScheduled = false;
const warmOnIdle = () => {
  if (warmScheduled || typeof window === 'undefined') return;
  warmScheduled = true;
  const warm = () => void loadModal().catch(() => undefined);
  const ric = (window as any).requestIdleCallback as undefined | ((cb: () => void, opts?: { timeout: number }) => number);
  if (typeof ric === 'function') ric(warm, { timeout: 4000 });
  else setTimeout(warm, 2000);
};

export const LazyModal = (props: ModalProps) => {
  const [Real, setReal] = useState<ComponentType<ModalProps> | null>(null);
  // true once the real Modal has committed: from then on it gets the real `isOpen`.
  const [armed, setArmed] = useState(false);
  // Already loaded (warmed, or another host opened): no wait at all.
  const Comp = Real ?? (props.isOpen ? loaded : null);

  useEffect(warmOnIdle, []);

  useEffect(() => {
    if (Real) return;
    if (Comp) {
      // From now on it stays mounted, as the static Modal always was.
      setReal(() => Comp);
      return;
    }
    if (!props.isOpen) return;
    let alive = true;
    loadModal()
      .then(component => alive && setReal(() => component))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [Real, Comp, props.isOpen]);

  useEffect(() => {
    if (Comp && !armed) setArmed(true);
  }, [Comp, armed]);

  if (!Comp) return null;
  return <Comp {...props} isOpen={armed && props.isOpen} />;
};

export default LazyModal;
