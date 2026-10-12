#!/usr/bin/env node
/**
 * Generates public/app-launch-shell.html — the splash page `public/app-launch-sw.js` serves
 * from the device on Android app launch (see src/common/utils/appLaunchShell.ts).
 *
 * The splash image comes from src/common/utils/appSplashImage.ts so both splashes stay
 * pixel-identical. Re-run after changing that image:  node scripts/gen-app-launch-shell.js
 */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const imageSource = fs.readFileSync(path.join(root, 'src/common/utils/appSplashImage.ts'), 'utf8');
const hexSvg = imageSource.match(/APP_SPLASH_HEX_SVG =\s*'([^']+)'/)?.[1];
if (!hexSvg) throw new Error('APP_SPLASH_HEX_SVG not found in appSplashImage.ts');
const splashSource = fs.readFileSync(path.join(root, 'src/common/utils/appSplash.ts'), 'utf8');
const alignJs = splashSource.match(/APP_SPLASH_ALIGN_JS =\s*"([^"]+)"/)?.[1];
if (!alignJs) throw new Error('APP_SPLASH_ALIGN_JS not found in appSplash.ts');
const hex = splashSource.match(/APP_SPLASH_HEX = \{ width: ([\d.]+), height: ([\d.]+) \}/);
if (!hex) throw new Error('APP_SPLASH_HEX not found in appSplash.ts');
const [hexW, hexH] = [Number(hex[1]), Number(hex[2])];
// The static first frame of the SSR splash (hexagon where the native splash drew it + loader);
// the real page then runs the logo move. Loader CSS mirrors APP_SPLASH_CSS.
const loaderCss = `#app-splash-loader{position:absolute;left:50%;bottom:calc(56px + env(safe-area-inset-bottom,0px));width:34px;height:34px;margin-left:-17px;color:#94a3b8}#app-splash-loader circle{animation:app-splash-dot 2s ease-in-out infinite}#app-splash-loader circle:nth-of-type(1){animation-delay:-.4s}#app-splash-loader circle:nth-of-type(2){animation-delay:-.2s}@keyframes app-splash-dot{0%,100%{opacity:1}50%{opacity:.25}}`;
const loaderSvg = splashSource.match(/APP_SPLASH_LOADER_SVG =\s*'([^']+)'/)?.[1];
if (!loaderSvg) throw new Error('APP_SPLASH_LOADER_SVG not found in appSplash.ts');

// Must match APP_LAUNCH_REFERRER_KEY in src/common/utils/appLaunchShell.ts.
const REFERRER_KEY = 'p24-app-launch-referrer';

// Same hexagon, size and place as the native splash and the SSR splash's first frame.
const html = `<!DOCTYPE html>
<html lang="fa-IR" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="viewport-fit=cover, width=device-width, initial-scale=1.0, minimum-scale=1.0, maximum-scale=1.0">
<meta name="robots" content="noindex">
<title>پذیرش۲۴</title>
<script>${alignJs}</script>
<style>html,body{margin:0;background:#fff}#s{position:fixed;inset:0;background:#fff}#app-splash-hex{position:absolute;left:50%;top:50%;width:${hexW}px;height:${hexH}px;margin:-${hexH / 2}px 0 0 -${hexW / 2}px;transform:translateY(var(--app-splash-dy,0px))}${loaderCss}</style>
</head>
<body>
<div id="s">${hexSvg}${loaderSvg}</div>
<script>try{sessionStorage.setItem('${REFERRER_KEY}',JSON.stringify({r:document.referrer,t:Date.now()}))}catch(e){}location.replace(location.href)</script>
</body>
</html>
`;

fs.writeFileSync(path.join(root, 'public/app-launch-shell.html'), html);
console.log(`public/app-launch-shell.html written (${html.length} bytes)`);
