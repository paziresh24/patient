/** React shell painted — safe to fade out the HTML #boot-loader overlay */
export const BOOT_SHELL_READY_EVENT = "hami:bootShellReady";

export function notifyBootShellReady() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(BOOT_SHELL_READY_EVENT));
}
