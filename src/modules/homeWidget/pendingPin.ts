import { nativeAppCommandUrl } from '@/modules/doctorHome/utils/nativePush';
import { useEffect, useState } from 'react';

/**
 * «افزودن به صفحهٔ اصلی» inside the app asks the launcher to add a widget (p24push://do/widget). Once the launcher has
 * placed it, app builds up to 5.0.0-sd open THIS site again with only the new widget's id: the catalog for «مراجعین
 * امروز» («برای این ویجت یکی را انتخاب کنید»), the kind's page for the others, without what the user had just chosen —
 * it looked as if nothing was added (2026-11-20). So the choice is kept here for a short while, and the page opened for
 * that new widget applies it at once (widget-set: the app saves it and shows the home screen with the widget).
 */
const KEY = 'p24-widget-pin';
/** The launcher's dialog plus the page's reopening fit well inside this; an old choice is never applied. */
const FRESH_MS = 3 * 60 * 1000;

type Pending = { kind: string; values: Record<string, string | boolean>; at: number };

export const rememberPin = (kind: string, values: Record<string, string | boolean>) => {
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ kind, values, at: Date.now() } as Pending));
  } catch {
    // private mode: the page opens as before
  }
};

/** The choice made just before a widget was placed, once (taken off storage); null when none or too old. */
export const takePin = (now = Date.now()): Pending | null => {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    window.localStorage.removeItem(KEY);
    const p = JSON.parse(raw) as Pending;
    if (!p || typeof p.kind !== 'string' || !/^[a-z0-9_-]{1,32}$/.test(p.kind) || typeof p.at !== 'number') return null;
    if (now - p.at > FRESH_MS || p.at > now) return null;
    return { kind: p.kind, values: p.values && typeof p.values === 'object' ? p.values : {}, at: p.at };
  } catch {
    return null;
  }
};

/**
 * On a page the app opened for a just-placed widget (id, no saved settings yet): when the user had just asked to add a
 * widget, its choice is applied to it. Chrome does not open the app from a page by itself (no user gesture: measured on
 * the emulator with 5.0.0-sd, 2026-11-20), so the page asks for one tap; `apply` sends widget-set (the app saves it and
 * shows the home screen with the widget). Null when there is nothing to apply.
 */
export const useLandPendingPin = (widgetId: string | undefined, query: Record<string, string | undefined>, ready: boolean) => {
  const [pin, setPin] = useState<Pending | null>(null);
  useEffect(() => {
    if (!ready || !widgetId) return;
    // a widget that already has settings (reopened from «Reconfigure») is not a new one
    const saved = Object.keys(query).some(k => !['id', 'size', 'kind', 'sample'].includes(k));
    if (saved) return;
    const taken = takePin();
    if (taken) setPin(taken);
  }, [ready, widgetId, query]);
  if (!pin || !widgetId) return null;
  return {
    kind: pin.kind,
    apply: () => {
      window.location.href = nativeAppCommandUrl('widget-set', { id: widgetId, kind: pin.kind, ...pin.values });
    },
  };
};
