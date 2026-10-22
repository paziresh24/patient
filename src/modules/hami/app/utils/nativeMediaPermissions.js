import { registerPlugin } from "@capacitor/core";

const AudioPermission = registerPlugin("AudioPermission");

export function isNativeCapacitorPlatform() {
  return !!window.Capacitor?.isNativePlatform?.();
}

/** موبایل وب یا اپ نیتیو — برای UX مخصوص لمسی (منوی گالری/دوربین/فایل و ...) */
export function isMobileWebOrNative() {
  if (typeof window === "undefined") return false;
  if (isNativeCapacitorPlatform()) return true;
  return window.matchMedia("(max-width: 768px)").matches;
}

export async function ensureNativeMicrophonePermission() {
  if (!isNativeCapacitorPlatform()) return true;
  try {
    await AudioPermission.request();
    return true;
  } catch {
    return false;
  }
}
