// Stylesheets of the messenger, in import order. See scripts/webpack/hami-css-loader.js.
// Pages of the messenger load lazily, so sheets can arrive after the messenger is on screen.
const sheets = [];
const listeners = new Set();

export function registerHamiCss(css) {
  if (sheets.includes(css)) return;
  sheets.push(css);
  listeners.forEach((listener) => listener(css));
}

export function getHamiCss() {
  return sheets;
}

export function subscribeHamiCss(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
