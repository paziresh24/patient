/** Fired when the first page of the tickets list has finished loading (or failed). */
export const TICKETS_LIST_READY_EVENT = "hami:ticketsListReady";

export function dispatchTicketsListReady() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(TICKETS_LIST_READY_EVENT));
}
