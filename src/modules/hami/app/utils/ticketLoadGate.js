/**
 * What a chat asks on opening beyond its messages (block status, call eligibility, intake…) waits
 * for the chat itself: fired together they queued in front of it, and the messages came last.
 */
const CAP_MS = 2500;
const SETTLE_MS = 40;
const loading = new Map();

export function noteTicketLoading(ticketId, promise) {
  const id = String(ticketId);
  loading.set(id, promise);
  promise.finally(() => {
    if (loading.get(id) === promise) loading.delete(id);
  });
}

export async function afterTicketLoad(ticketId) {
  // a child's effect runs before the page's: give the page's load a moment to start
  await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
  const pending = loading.get(String(ticketId));
  if (!pending) return;
  await Promise.race([pending, new Promise((resolve) => setTimeout(resolve, CAP_MS))]);
}
