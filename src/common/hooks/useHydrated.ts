import { useSyncExternalStore } from 'react';

const subscribe = () => () => {};
const clientSnapshot = () => true;
const serverSnapshot = () => false;

/**
 * False on the server and during the hydration render (so the client's first
 * render matches the server HTML — no React #418/#423), true right after.
 * Unlike `useClientMounted`, a component that mounts after the page has
 * hydrated (client navigation, rows fetched on the client) gets `true` on its
 * very first render, so it never paints a frame without client-only content.
 */
export const useHydrated = () => useSyncExternalStore(subscribe, clientSnapshot, serverSnapshot);
