/** سرور گفته اپ اندروید تماس را نیتیو زنگ می‌زند و این صفحه هم روی اندروید باز است */
export function ringsNatively(call, ua = typeof navigator === "undefined" ? "" : navigator.userAgent) {
  return !!call?.nativeRing && /Android/i.test(ua || "");
}
