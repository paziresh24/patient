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
const image = imageSource.match(/'(data:image\/png;base64,[^']+)'/)?.[1];
if (!image) throw new Error('APP_SPLASH_IMAGE not found in appSplashImage.ts');
const splashSource = fs.readFileSync(path.join(root, 'src/common/utils/appSplash.ts'), 'utf8');
const alignJs = splashSource.match(/APP_SPLASH_ALIGN_JS =\s*"([^"]+)"/)?.[1];
if (!alignJs) throw new Error('APP_SPLASH_ALIGN_JS not found in appSplash.ts');
const loaderCss = splashSource.match(/APP_SPLASH_LOADER_CSS =\s*'([^']+)'/)?.[1];
if (!loaderCss) throw new Error('APP_SPLASH_LOADER_CSS not found in appSplash.ts');
const loaderSvg = splashSource.match(/APP_SPLASH_LOADER_SVG =\s*'([^']+)'/)?.[1];
if (!loaderSvg) throw new Error('APP_SPLASH_LOADER_SVG not found in appSplash.ts');

// Must match APP_LAUNCH_REFERRER_KEY in src/common/utils/appLaunchShell.ts.
const REFERRER_KEY = 'p24-app-launch-referrer';

// Same box as the native splash and the SSR splash (APP_SPLASH_STYLE): 300px centred, white.
const html = `<!DOCTYPE html>
<html lang="fa-IR" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="viewport-fit=cover, width=device-width, initial-scale=1.0, minimum-scale=1.0, maximum-scale=1.0">
<meta name="robots" content="noindex">
<title>پذیرش۲۴</title>
<script>${alignJs}</script>
<style>html,body{margin:0;background:#fff}#s img{transform:translateY(var(--app-splash-dy,0px))}#s{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:#fff}${loaderCss}</style>
</head>
<body>
<div id="s"><img src="${image}" alt="" width="300" height="300">${loaderSvg}</div>
<script>try{sessionStorage.setItem('${REFERRER_KEY}',JSON.stringify({r:document.referrer,t:Date.now()}))}catch(e){}location.replace(location.href)</script>
</body>
</html>
`;

fs.writeFileSync(path.join(root, 'public/app-launch-shell.html'), html);
console.log(`public/app-launch-shell.html written (${html.length} bytes)`);
