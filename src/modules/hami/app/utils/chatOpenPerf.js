import { ENV } from "../env";
/**
 * Step-by-step console timing for chat navigation (open + back).
 * Enabled in dev, or in production when localStorage.chatOpenPerf === "1".
 */

const OPEN_PREFIX = "[ChatOpenPerf]";
const BACK_PREFIX = "[ChatBackPerf]";
const SLOW_GAP_MS = 100;

/** @type {{ kind: "open" | "back", ticketId?: string, fromTicketId?: string, startTime: number, lastMark: number, seenSteps: Set<string>, steps: Array<{ step: string, sinceStart: number, sinceLast: number, detail?: unknown }> } | null} */
let activeTrace = null;

function isEnabled() {
  if (ENV.DEV) return true;
  try {
    return localStorage.getItem("chatOpenPerf") === "1";
  } catch {
    return false;
  }
}

function getPrefix() {
  return activeTrace?.kind === "back" ? BACK_PREFIX : OPEN_PREFIX;
}

function formatMs(ms) {
  return `${ms.toFixed(1)}ms`;
}

function pushStep(step, sinceStart, sinceLast, detail) {
  if (!activeTrace) return;

  activeTrace.lastMark = activeTrace.startTime + sinceStart;
  activeTrace.steps.push({ step, sinceStart, sinceLast, detail });

  const detailText =
    detail && Object.keys(detail).length > 0 ? detail : undefined;
  console.log(
    `${getPrefix()} +${formatMs(sinceLast)} (total ${formatMs(sinceStart)}) ${step}`,
    detailText ?? ""
  );

  if (sinceLast >= SLOW_GAP_MS) {
    console.warn(
      `${getPrefix()} slow gap ${formatMs(sinceLast)} before "${step}"`
    );
  }
}

function startTrace(kind, options = {}) {
  if (!isEnabled()) return;

  if (activeTrace) {
    const label =
      activeTrace.kind === "back"
        ? `back from #${activeTrace.fromTicketId}`
        : `#${activeTrace.ticketId}`;
    console.warn(`${getPrefix()} cancelled previous trace for ${label}`);
    activeTrace = null;
  }

  const now = performance.now();
  activeTrace = {
    kind,
    ticketId: options.ticketId != null ? String(options.ticketId) : undefined,
    fromTicketId:
      options.fromTicketId != null ? String(options.fromTicketId) : undefined,
    startTime: now,
    lastMark: now,
    seenSteps: new Set(),
    steps: [],
  };

  markStep("trace-started", { source: options.source });
}

function markStep(step, detail) {
  if (!isEnabled() || !activeTrace) return;

  const now = performance.now();
  const sinceStart = now - activeTrace.startTime;
  const sinceLast = now - activeTrace.lastMark;
  pushStep(step, sinceStart, sinceLast, detail);
}

function markStepOnce(step, detail) {
  if (!isEnabled() || !activeTrace) return;
  if (activeTrace.seenSteps.has(step)) return;
  activeTrace.seenSteps.add(step);
  markStep(step, detail);
}

function completeTrace(detail) {
  if (!isEnabled() || !activeTrace) return;

  const trace = activeTrace;
  const total = performance.now() - trace.startTime;
  const prefix = trace.kind === "back" ? BACK_PREFIX : OPEN_PREFIX;
  const title =
    trace.kind === "back"
      ? `BACK COMPLETE — from ticket #${trace.fromTicketId} in ${formatMs(total)}`
      : `OPEN COMPLETE — ticket #${trace.ticketId} in ${formatMs(total)}`;

  activeTrace = null;

  console.group(`${prefix} ${title}`);
  trace.steps.forEach(({ step, sinceStart, sinceLast, detail: stepDetail }) => {
    const extra =
      stepDetail && Object.keys(stepDetail).length > 0
        ? ` ${JSON.stringify(stepDetail)}`
        : "";
    console.log(
      `  ${formatMs(sinceStart).padStart(8)} (+${formatMs(sinceLast).padStart(7)}) ${step}${extra}`
    );
  });
  if (detail && Object.keys(detail).length > 0) {
    console.log("  details:", detail);
  }
  console.groupEnd();
}

// ── Open chat (list → chat) ─────────────────────────────────────────────

export function startChatOpenTrace(ticketId, options = {}) {
  const id = ticketId != null ? String(ticketId) : "";
  if (!id) return;
  if (activeTrace?.kind === "open" && activeTrace.ticketId === id) return;
  startTrace("open", { ticketId: id, source: options.source || "chats-list" });
}

export function getActiveChatOpenTraceTicketId() {
  return activeTrace?.kind === "open" ? activeTrace.ticketId ?? null : null;
}

export function isChatOpenTraceActive(ticketId) {
  if (!activeTrace || activeTrace.kind !== "open") return false;
  if (ticketId == null) return true;
  return activeTrace.ticketId === String(ticketId);
}

export function markChatOpenStep(step, detail) {
  if (!activeTrace || activeTrace.kind !== "open") return;
  markStep(step, detail);
}

export function markChatOpenStepOnce(step, detail) {
  if (!activeTrace || activeTrace.kind !== "open") return;
  markStepOnce(step, detail);
}

export function completeChatOpenTrace(detail) {
  if (!activeTrace || activeTrace.kind !== "open") return;
  completeTrace(detail);
}

export function cancelChatOpenTrace(reason) {
  if (!activeTrace || activeTrace.kind !== "open") return;
  if (isEnabled()) {
    console.warn(`${OPEN_PREFIX} trace cancelled for #${activeTrace.ticketId}`, reason ?? "");
  }
  activeTrace = null;
}

export function scheduleChatOpenNavigateProbes() {
  if (!activeTrace || activeTrace.kind !== "open") return;
  scheduleNavigateProbes();
}

// ── Back to list (chat → list) ──────────────────────────────────────────

export function startChatBackTrace(fromTicketId, options = {}) {
  const id = fromTicketId != null ? String(fromTicketId) : "";
  if (!id) return;
  if (activeTrace?.kind === "back" && activeTrace.fromTicketId === id) return;
  startTrace("back", {
    fromTicketId: id,
    source: options.source || "chat-header-back",
  });
}

export function getActiveChatBackTraceFromTicketId() {
  return activeTrace?.kind === "back" ? activeTrace.fromTicketId ?? null : null;
}

export function isChatBackTraceActive(fromTicketId) {
  if (!activeTrace || activeTrace.kind !== "back") return false;
  if (fromTicketId == null) return true;
  return activeTrace.fromTicketId === String(fromTicketId);
}

export function markChatBackStep(step, detail) {
  if (!activeTrace || activeTrace.kind !== "back") return;
  markStep(step, detail);
}

export function markChatBackStepOnce(step, detail) {
  if (!activeTrace || activeTrace.kind !== "back") return;
  markStepOnce(step, detail);
}

export function completeChatBackTrace(detail) {
  if (!activeTrace || activeTrace.kind !== "back") return;
  completeTrace(detail);
}

export function scheduleChatBackNavigateProbes() {
  if (!activeTrace || activeTrace.kind !== "back") return;
  scheduleNavigateProbes();
}

function scheduleNavigateProbes() {
  queueMicrotask(() => markStepOnce("after-navigate-microtask"));
  requestAnimationFrame(() => {
    markStepOnce("after-navigate-raf1");
    requestAnimationFrame(() => markStepOnce("after-navigate-raf2"));
  });
}

export function isChatsListRoute(pathname) {
  return pathname === "/" || pathname === "/chats";
}
