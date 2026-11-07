/** Widgets retired from the profile whose data endpoint must no longer be called. */
const REMOVED_WIDGET_IDS = new Set(['aed80eahprc1qs0']);
const REMOVED_APP_KEYS = new Set(['cywoc24']);

export function hasCallableDataEndpoint(widget: { id?: string; app?: string; data_endpoint?: string } | null | undefined): boolean {
  if (!widget?.data_endpoint) return false;
  if (widget.id && REMOVED_WIDGET_IDS.has(widget.id)) return false;
  if (widget.app && REMOVED_APP_KEYS.has(widget.app)) return false;
  return true;
}
