// Stylesheets of the messenger, in import order. See scripts/webpack/hami-css-loader.js.
const sheets = [];

export function registerHamiCss(css) {
  if (!sheets.includes(css)) sheets.push(css);
}

export function getHamiCss() {
  return sheets;
}
