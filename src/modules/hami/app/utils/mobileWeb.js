/** موبایل وب — برای UX مخصوص لمسی (منوی گالری/دوربین/فایل و ...) */
export function isMobileWebOrNative() {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(max-width: 768px)").matches;
}
