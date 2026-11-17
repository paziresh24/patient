// Page-view beacon for profile pages (doctor / center).
// POST https://drprofile.paziresh24.com/api/visits (profile-api, Redis-buffered counter).
// - nothing here is trusted by the server as an identity: it only needs the owner ids;
//   the visitor (IP + user-agent) is derived server-side, so no terminal_id / setTerminal call.
// - urlencoded body is CORS-safelisted: no preflight, so sendBeacon works cross-origin.
// - never throws and never blocks rendering: a lost view must not break a profile.

export type VisitType = 'doctor' | 'center';
export type VisitGateway = 'web' | 'app';

export interface VisitBeaconParams {
  ownerId?: string | number | null;
  serverId?: string | number | null;
  type: VisitType;
  /** 'app' for the Android/iOS shell (TWA/PWA), default 'web'. Anything else is sent as 'web'. */
  gateway?: VisitGateway;
}

export interface VisitBeaconDeps {
  baseUrl: string;
  sendBeacon?: (url: string, data?: Blob | string | null) => boolean;
  fetchFn?: (url: string, init?: Record<string, unknown>) => Promise<unknown>;
}

const ID_RE = /^[A-Za-z0-9-]{1,36}$/;

export const VISITS_PATH = '/api/visits';

export function buildVisitBody({ ownerId, serverId, type, gateway }: VisitBeaconParams): string | null {
  const owner = ownerId == null ? '' : String(ownerId).trim();
  const server = serverId == null ? '' : String(serverId).trim();
  if (!ID_RE.test(owner) || !/^[0-9]{1,9}$/.test(server) || Number(server) <= 0) return null;
  if (type !== 'doctor' && type !== 'center') return null;
  return new URLSearchParams({ owner_id: owner, server_id: server, type, gateway: gateway === 'app' ? 'app' : 'web' }).toString();
}

/** Returns true when a request was handed to the browser; false when skipped or impossible. */
export function sendVisitBeacon(params: VisitBeaconParams, deps: VisitBeaconDeps): boolean {
  try {
    const body = buildVisitBody(params);
    if (!body) return false;
    const url = `${deps.baseUrl.replace(/\/+$/, '')}${VISITS_PATH}`;

    if (deps.sendBeacon) {
      const blob = new Blob([body], { type: 'application/x-www-form-urlencoded' });
      if (deps.sendBeacon(url, blob)) return true;
    }
    if (deps.fetchFn) {
      void Promise.resolve(
        deps.fetchFn(url, { method: 'POST', body, keepalive: true, mode: 'no-cors', credentials: 'omit' }),
      ).catch(() => undefined);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

/** Browser wiring: only call from the client. */
export function browserVisitDeps(baseUrl: string): VisitBeaconDeps {
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  return {
    baseUrl,
    sendBeacon: nav && typeof nav.sendBeacon === 'function' ? nav.sendBeacon.bind(nav) : undefined,
    fetchFn: typeof fetch === 'function' ? (u, i) => fetch(u, i as never) : undefined,
  };
}
