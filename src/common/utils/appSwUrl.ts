/**
 * Address of the new app's whole-site worker (public/app-sw.js). ArvanCloud keeps serving an old copy of the bare
 * /app-sw.js (it ignores the no-cache headers), so phones would never see a new worker. The query makes each
 * version a new address: BUMP APP_SW_VERSION WHENEVER public/app-sw.js CHANGES.
 */
export const APP_SW_VERSION = '2026-11-18-2';
export const APP_SW_URL = `/app-sw.js?v=${APP_SW_VERSION}`;
