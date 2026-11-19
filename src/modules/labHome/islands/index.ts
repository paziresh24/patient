/** The lean home's islands (island.tsx): each one its own chunk, requested after idle or at the first touch. */
import { createIsland } from './island';
import type { SessionHeaderProps } from './sessionHeader';

export const ISLANDS = ['session-header', 'location', 'recent', 'health', 'consult', 'footer', 'bottom-nav'] as const;

export const SessionHeaderIsland = createIsland<SessionHeaderProps>('session-header', () => import('./sessionHeader'));
export const LocationScriptIsland = createIsland<{}>('location', () => import('./locationScript'));
export const RecentIsland = createIsland<{}>('recent', () => import('./recent'));
export const HealthAssistantsIsland = createIsland<{}>('health', () => import('./healthAssistants'));
export const ConsultIsland = createIsland<{}>('consult', () => import('./consult'));
export const FooterIsland = createIsland<{}>('footer', () => import('./footer'));
export const BottomNavIsland = createIsland<{}>('bottom-nav', () => import('./bottomNav'));
