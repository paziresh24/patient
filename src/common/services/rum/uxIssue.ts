import type { AxiosInstance } from 'axios';

/**
 * RUM for problems the patient feels inside the booking flow (ghane DR-52).
 *
 * `route_transition` measures moving between pages; this reports what goes wrong *inside*
 * a booking step, from the browser, at the moment it happens — in the same shape as the
 * `FactorIssue` events (`book_error`, …) so both can be read together:
 *
 *   slow_api            a booking call finished, but took longer than its limit
 *   api_failed          network error, timeout or a 5xx answer
 *   left_while_waiting  the page was hidden/closed while a booking call was still pending
 *   api_ok              a small sample of fine calls, so a rate has a denominator
 *
 * It stays silent when things are fine. Limits and the on/off switch live in GrowthBook
 * (`rum:ux-issue`), so they change without a release.
 *
 * Privacy: request fields are an allow-list (ids only). Patient name, mobile number,
 * national code, tokens and query strings are never sent.
 */

export type UxIssueType = 'slow_api' | 'api_failed' | 'left_while_waiting' | 'api_ok';
export type LeaveReason = 'page_hidden' | 'pagehide';

export interface TrackedApi {
  /** Logical name sent as `api` — stable even when GrowthBook remaps the address. */
  name: string;
  /** Key in a GrowthBook `*:api-endpoints` map, when the address can be remapped. */
  key?: string;
  /** Default path. */
  path: string;
  /** The path is a prefix (ids follow it). */
  prefix?: boolean;
  limitMs: number;
}

export const BOOKING_APIS: TrackedApi[] = [
  { name: 'getFreeTurn', key: 'first_time_available', path: '/api/getFreeTurn', limitMs: 3000 },
  { name: 'getFreeDays', key: 'available_days', path: '/api/getFreeDays', limitMs: 3000 },
  { name: 'getFreeTurns', key: 'available_times', path: '/api/getFreeTurns', limitMs: 3000 },
  { name: 'suspend', key: 'block_slot', path: '/api/suspend', limitMs: 3000 },
  { name: 'bookRequest', key: 'create_new_request_booking', path: '/api/bookRequest', limitMs: 5000 },
  { name: 'book', key: 'create_new_booking', path: '/api/book', limitMs: 5000 },
  { name: 'listSubUser', key: 'list', path: '/api/listSubUser', limitMs: 3000 },
  { name: 'consultInvoiceDetails', key: 'consult_invoice_details', path: '/api/consultInvoiceDetails', limitMs: 3000 },
  { name: 'discount_inquiry', path: '/api/discount/v1/inquiry', limitMs: 3000 },
  { name: 'consult_payment', path: '/consult-payment', limitMs: 4000 },
  { name: 'center_payment', key: 'center_payment', path: '/center-payment', limitMs: 4000 },
  { name: 'getBooks', key: 'get_books', path: '/api/getBooks', limitMs: 3000 },
  { name: 'user_book', key: 'user_book', path: '/user/v1/book/', prefix: true, limitMs: 3000 },
];

export interface UxIssueConfig {
  enabled?: boolean;
  /** Per-call limit in ms, by logical name. */
  limits?: Record<string, number>;
  /** A pending call younger than this is not "left while waiting". */
  min_wait_ms?: number;
  /** Share of fine calls reported as `api_ok`. */
  ok_sample_rate?: number;
}

export const UX_ISSUE_FEATURE = 'rum:ux-issue';
export const ENDPOINT_FEATURES = ['booking:api-endpoints', 'subuser:api-endpoints'];
const DEFAULT_MIN_WAIT_MS = 3000;
const DEFAULT_OK_SAMPLE_RATE = 0.02;
const MESSAGE_MAX = 300;

/** What the page knows and the request layer does not. Set by the booking and invoice pages. */
export interface UxIssueContext {
  step?: string;
  doctor_name?: string;
  center_id?: string;
  service_id?: string;
  user_center_id?: string;
  book_id?: string;
  has_price?: boolean;
}

let context: UxIssueContext = {};

export function setUxIssueContext(next: UxIssueContext) {
  context = { ...context, ...next };
}

export function clearUxIssueContext() {
  context = {};
}

export interface UxIssuePayload extends UxIssueContext {
  event_type: UxIssueType;
  api: string;
  api_url: string | null;
  http_status: number | null;
  response_status_code: string | number | null;
  response_message_text: string | null;
  /** Same text under the name `FactorIssue` events use. */
  message: string | null;
  duration_ms?: number;
  limit_ms?: number;
  waited_ms?: number;
  leave_reason?: LeaveReason;
  reason?: string;
  sample_rate?: number;
  ms_since_page_load: number;
  attempt: number;
  request_code?: string;
  server_id?: string;
  payment_method?: string;
  request_id: string | null;
  connection: string | null;
  online: boolean | null;
  user_agent: string | null;
  build_id: string | null;
  user_id: string | number | null;
}

const pathOf = (url: string) => {
  const withoutQuery = url.split('?')[0].split('#')[0];
  const match = withoutQuery.match(/^[a-z][a-z0-9+.-]*:\/\/[^/]+(\/.*)?$/i);
  return match ? match[1] ?? '/' : withoutQuery;
};

const matches = (requestPath: string, target: string, prefix?: boolean) => {
  const targetPath = pathOf(target);
  if (!targetPath || targetPath === '/') return false;
  if (prefix) return requestPath.includes(targetPath);
  return requestPath === targetPath || requestPath.endsWith(targetPath);
};

export function resolveApi(url: string | undefined, endpointMaps: Record<string, string>): TrackedApi | undefined {
  if (!url || typeof url !== 'string') return undefined;
  const requestPath = pathOf(url);
  return BOOKING_APIS.find(api => {
    const remapped = api.key ? endpointMaps?.[api.key] : undefined;
    if (typeof remapped === 'string' && remapped && matches(requestPath, remapped, api.prefix)) return true;
    return matches(requestPath, api.path, api.prefix);
  });
}

const REQUEST_FIELDS = ['center_id', 'server_id', 'user_center_id', 'service_id', 'request_code', 'book_id', 'payment_method'];

interface RequestLike {
  baseURL?: string;
  url?: string;
  headers?: any;
  params?: any;
  data?: any;
}

const readSource = (source: any, key: string): unknown => {
  if (!source) return undefined;
  if (typeof source.get === 'function') {
    try {
      const value = source.get(key);
      if (value !== null && value !== undefined) return value;
    } catch {
      return undefined;
    }
  }
  if (typeof source === 'object') return source[key];
  return undefined;
};

/** Ids needed to find the same request in server logs. Allow-list only — never patient data. */
export function pickRequestFields(config: RequestLike): Record<string, string> {
  let data = config?.data;
  if (typeof data === 'string') {
    try {
      data = JSON.parse(data);
    } catch {
      data = undefined;
    }
  }
  const out: Record<string, string> = {};
  for (const key of REQUEST_FIELDS) {
    for (const source of [config?.headers, config?.params, data]) {
      const value = readSource(source, key);
      if ((typeof value === 'string' || typeof value === 'number') && String(value) !== '') {
        out[key] = String(value).slice(0, 80);
        break;
      }
    }
  }
  return out;
}

const fullUrl = (config: RequestLike): string | null => {
  const url = config?.url;
  if (!url) return null;
  const absolute = /^[a-z][a-z0-9+.-]*:\/\//i.test(url);
  const joined = absolute ? url : `${(config.baseURL ?? '').replace(/\/+$/, '')}/${url.replace(/^\/+/, '')}`;
  return joined.split('?')[0].split('#')[0];
};

interface ResponseLike {
  config?: any;
  status?: number;
  headers?: any;
  data?: any;
}

interface ErrorLike {
  config?: any;
  code?: string;
  message?: string;
  response?: ResponseLike;
}

interface Pending {
  api: TrackedApi;
  startedAt: number;
  attempt: number;
  apiUrl: string | null;
  fields: Record<string, string>;
  leftReported: boolean;
}

export interface UxIssueDeps {
  now: () => number;
  send: (payload: UxIssuePayload) => void;
  getConfig: () => UxIssueConfig | undefined;
  getEndpointMaps: () => Record<string, string>;
  random: () => number;
  getDevice: () => Pick<UxIssuePayload, 'connection' | 'online' | 'user_agent' | 'build_id' | 'user_id'>;
}

const MARK = '__uxIssueId';

/**
 * The detector, free of axios and the DOM so it can be tested. Monitoring must never hurt
 * the booking request: every entry point swallows its own failures.
 */
export function createUxIssueDetector(deps: UxIssueDeps) {
  const pending = new Map<number, Pending>();
  const attempts = new Map<string, number>();
  let nextId = 1;

  const config = (): UxIssueConfig => deps.getConfig() ?? {};

  const bodyFields = (response?: ResponseLike) => {
    const body = response?.data && typeof response.data === 'object' ? response.data : undefined;
    const status = body?.status;
    const message = typeof body?.message === 'string' ? body.message.slice(0, MESSAGE_MAX) : null;
    const requestId = response?.headers?.['x-request-id'];
    return {
      http_status: typeof response?.status === 'number' ? response.status : null,
      response_status_code: typeof status === 'string' || typeof status === 'number' ? status : null,
      response_message_text: message,
      message,
      request_id: typeof requestId === 'string' ? requestId : null,
      book_id: typeof body?.book_info?.id === 'string' ? body.book_info.id : undefined,
    };
  };

  const emit = (type: UxIssueType, entry: Pending, extra: Partial<UxIssuePayload>, response?: ResponseLike) => {
    const body = bodyFields(response);
    const payload: UxIssuePayload = {
      event_type: type,
      ...context,
      ...entry.fields,
      api: entry.api.name,
      api_url: entry.apiUrl,
      ...body,
      book_id: body.book_id ?? entry.fields.book_id ?? context.book_id,
      ms_since_page_load: Math.round(deps.now()),
      attempt: entry.attempt,
      ...deps.getDevice(),
      ...extra,
    };
    deps.send(payload);
  };

  const take = (source: any): Pending | undefined => {
    const id = source?.[MARK];
    if (typeof id !== 'number') return undefined;
    const entry = pending.get(id);
    pending.delete(id);
    return entry;
  };

  return {
    onRequest<T extends RequestLike>(requestConfig: T): T {
      try {
        if (config().enabled === false) return requestConfig;
        const url = fullUrl(requestConfig);
        const api = resolveApi(url ?? undefined, deps.getEndpointMaps() ?? {});
        if (!api) return requestConfig;
        const attempt = (attempts.get(api.name) ?? 0) + 1;
        attempts.set(api.name, attempt);
        const id = nextId++;
        pending.set(id, {
          api,
          startedAt: deps.now(),
          attempt,
          apiUrl: url,
          fields: pickRequestFields(requestConfig),
          leftReported: false,
        });
        (requestConfig as any)[MARK] = id;
      } catch {
        // never block the request
      }
      return requestConfig;
    },

    onResponse(response: ResponseLike) {
      try {
        const entry = take(response?.config);
        if (!entry) return;
        const cfg = config();
        if (cfg.enabled === false) return;
        const duration = Math.round(deps.now() - entry.startedAt);
        const limit = cfg.limits?.[entry.api.name] ?? entry.api.limitMs;
        if (duration > limit) {
          emit('slow_api', entry, { duration_ms: duration, limit_ms: limit }, response);
          return;
        }
        const rate = cfg.ok_sample_rate ?? DEFAULT_OK_SAMPLE_RATE;
        if (rate > 0 && deps.random() < rate) {
          emit('api_ok', entry, { duration_ms: duration, limit_ms: limit, sample_rate: rate }, response);
        }
      } catch {
        // swallow
      }
    },

    onError(error: ErrorLike) {
      try {
        const entry = take(error?.config);
        if (!entry) return;
        if (config().enabled === false) return;
        const status = error.response?.status;
        let reason: string | undefined;
        if (typeof status === 'number') {
          if (status >= 500) reason = `http_${status}`;
        } else if (error.code === 'ERR_CANCELED') {
          reason = undefined;
        } else if (error.code === 'ETIMEDOUT' || error.code === 'ECONNABORTED') {
          reason = 'timeout';
        } else {
          reason = 'network';
        }
        if (!reason) return;
        emit('api_failed', entry, { reason, duration_ms: Math.round(deps.now() - entry.startedAt) }, error.response);
      } catch {
        // swallow
      }
    },

    onPageHide(leaveReason: LeaveReason) {
      try {
        const cfg = config();
        if (cfg.enabled === false) return;
        const minWait = cfg.min_wait_ms ?? DEFAULT_MIN_WAIT_MS;
        pending.forEach(entry => {
          if (entry.leftReported) return;
          const waited = Math.round(deps.now() - entry.startedAt);
          if (waited < minWait) return;
          entry.leftReported = true;
          emit('left_while_waiting', entry, { waited_ms: waited, leave_reason: leaveReason });
        });
      } catch {
        // swallow
      }
    },
  };
}

/**
 * Wires the detector to the axios clients and the page lifecycle. Returns a cleanup function.
 * `send` and the GrowthBook reader are passed in so this module stays free of `_app` imports.
 */
export function startUxIssueRum(options: {
  clients: AxiosInstance[];
  send: (payload: UxIssuePayload) => void;
  getFeature: <T>(key: string, fallback: T) => T;
}): () => void {
  if (typeof window === 'undefined') return () => undefined;

  const detector = createUxIssueDetector({
    now: () => (typeof performance !== 'undefined' ? performance.now() : Date.now()),
    send: options.send,
    getConfig: () => options.getFeature<UxIssueConfig>(UX_ISSUE_FEATURE, {}),
    getEndpointMaps: () =>
      ENDPOINT_FEATURES.reduce<Record<string, string>>(
        (all, key) => ({ ...all, ...options.getFeature<Record<string, string>>(key, {}) }),
        {},
      ),
    random: Math.random,
    getDevice: () => ({
      connection: (navigator as any)?.connection?.effectiveType ?? null,
      online: typeof navigator?.onLine === 'boolean' ? navigator.onLine : null,
      user_agent: navigator?.userAgent ?? null,
      build_id: (window as any).__NEXT_DATA__?.buildId ?? null,
      user_id: (window as any).user?.id ?? null,
    }),
  });

  const ejectors = options.clients.map(client => {
    const requestId = client.interceptors.request.use(requestConfig => detector.onRequest(requestConfig));
    const responseId = client.interceptors.response.use(
      response => {
        detector.onResponse(response);
        return response;
      },
      error => {
        detector.onError(error);
        return Promise.reject(error);
      },
    );
    return () => {
      client.interceptors.request.eject(requestId);
      client.interceptors.response.eject(responseId);
    };
  });

  const onVisibility = () => {
    if (document.visibilityState === 'hidden') detector.onPageHide('page_hidden');
  };
  const onPageHide = () => detector.onPageHide('pagehide');
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('pagehide', onPageHide);

  return () => {
    ejectors.forEach(eject => eject());
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('pagehide', onPageHide);
  };
}
