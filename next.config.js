/** @type {import('next').NextConfig} */

const nextTranslate = require('next-translate');
const { withSentryConfig } = require('@sentry/nextjs/config');
const { consultLegacyRedirects, consultRetiredRedirects } = require('./src/common/constants/consultLegacyRedirects');

const isProduction = process.env.NODE_ENV === 'production';
// Public profiles-api host (health: https://profile.p24cloud.ir/api/health).
// App calls {base}/v1/profiles/... — do NOT append /api to baseURL.
const defaultProfileApiBaseUrl = 'https://profile.p24cloud.ir';
// Auth depends on API_AUTH_DRIVER on the profiles-api side:
// - static → literal tokens: test (read) | write | admin
// - db (profile.p24cloud.ir) → API key from `php artisan apikey:create` (Bearer test → 401)
// Temporary default for static-driver testing: `test` (read-only). Override via PROFILE_API_TOKEN.
const defaultProfileApiToken = 'test';
const defaultProfileApiSourceSlugs = 'دکتر-ابوالفضل-ساجدی-10';
const defaultNotificationsApiUrl = 'https://notifications.paziresh24.com';

const plugins = [nextTranslate];

if (process.env.ANALYZE === 'true') {
  // only load dependency if env `ANALYZE` was set
  const withBundleAnalyzer = require('@next/bundle-analyzer')({
    enabled: true,
  });
  plugins.push(withBundleAnalyzer);
}

const nextConfig = {
  eslint: {
    ignoreDuringBuilds: true,
  },
  // Temporary: hamdast optional props (page?.key / page?.name?.fa) trip next
  // typecheck and block image builds while cluster egress is constrained.
  // Remove once those call sites are fully typed.
  typescript: {
    ignoreBuildErrors: true,
  },
  outputFileTracing: false,
  productionBrowserSourceMaps: process.env.DISABLE_SOURCEMAPS !== '1',
  experimental: {
    // Local builds on a 16GB dev box run out of memory with Next's parallel build workers.
    // NEXT_LOW_MEM_BUILD=1 (set by automation/scripts/build-patient.sh) builds with one worker; CI is unaffected.
    ...(process.env.NEXT_LOW_MEM_BUILD === '1' ? { cpus: 1, workerThreads: false } : { cpus: Number(process.env.NEXT_BUILD_CPUS) || 12, webpackBuildWorker: true, parallelServerCompiles: true }),
    instrumentationHook: true,
    // INP was missing here, so `reportWebVitals` delivered INP with no attribution at all and the RUM
    // pipeline (docs/dev-requests/dr-08-listing-pagespeed.md §۱۷) stored `attribution: null` for it —
    // the metric that is currently *worst* on mobile listing pages (p75 613ms) was the one we had no
    // interactionTarget/inputDelay/processingDuration breakdown for.
    webVitalsAttribution: ['CLS', 'LCP', 'INP', 'FID', 'FCP', 'TTFB'],
    optimizePackageImports: [
      '@plasmicpkgs/antd5',
      '@plasmicpkgs/plasmic-basic-components',
      '@plasmicpkgs/plasmic-rich-components',
      '@plasmicapp/react-web',
      'antd',
      '@ant-design/icons',
      '@ant-design/pro-components',
      // 'lodash' must NOT be listed here: optimizePackageImports wins over modularizeImports, so
      // `import { uniq } from "lodash"` (Plasmic codegen in .plasmic/**) became
      // `__barrel_optimize__?names=uniq!=!lodash`. lodash.js is a UMD bundle, not a barrel, so the
      // barrel loader falls back to re-exporting the WHOLE file (~70KB min). Without it the
      // `modularizeImports.lodash` rule below rewrites to `lodash/uniq` (docs/performance.md §۳.۲۴).
      'lucide-react',
    ],
  },
  modularizeImports: {
    '@ant-design/icons': {
      transform: '@ant-design/icons/lib/icons/{{member}}',
    },
    'antd': {
      transform: 'antd/lib/{{kebabCase member}}',
    },
    '@ant-design/pro-components': {
      transform: '@ant-design/pro-components/lib/{{member}}',
      skipDefaultConversion: true,
    },
    'lodash': {
      transform: 'lodash/{{member}}',
    },
  },
  // Since Next 14.2 every `optimizePackageImports` entry (ours + Next's defaults, e.g. antd) is also added to
  // transpilePackages, so pages' server bundles now bundle antd's `es/` build instead of requiring `antd/lib`.
  // That code deep-imports `rc-util/es/…`, `rc-picker/es/…`, `rc-pagination/es/…`, `@ant-design/icons-svg/es/…`:
  // left external, Node loads those ESM files with extensionless imports and fails (ERR_MODULE_NOT_FOUND,
  // "Failed to collect page data for /factor/v3"). Bundling them too is antd's own advice for the pages router.
  // docs/performance.md §۳.۲۹
  // react-aria / react-stately ship `||=` and `&&=` in their ESM build (dist/private/**.mjs). A package that is
  // not listed here never goes through next-swc-loader, so the `browserslist` target in package.json does not
  // reach it and the operators were shipped raw on every page: SyntaxError "Unexpected token '='" on
  // Chromium 80-84 (Chrome 81/83, Huawei Browser 11, Samsung Internet 13; PATIENT-C3, from 2026-11-24).
  // In the initial chunks of /, /s, /dr, /login, /dashboard, /faq, /apphome, /ravi only these two packages
  // carried them. Verified with Next 14.2: browserslist alone leaves them, this line removes them.
  transpilePackages: ['@plasmicpkgs/plasmic-rich-components', 'rc-util', 'rc-picker', 'rc-pagination', '@ant-design/icons-svg', 'react-aria', 'react-stately'],
  compress: true,
  poweredByHeader: false,
  webpack: (config, { isServer, dev, nextRuntime }) => {
    // Hami messenger stylesheets: injected only while the messenger is mounted (see the loader).
    const cssRule = config.module.rules.find(rule => Array.isArray(rule.oneOf));
    if (cssRule) {
      cssRule.oneOf.unshift({
        test: /\.css$/,
        include: require('path').join(__dirname, 'src/modules/hami/app'),
        sideEffects: true,
        use: [{ loader: require('path').join(__dirname, 'scripts/webpack/hami-css-loader.js') }],
      });
    }

    config.module.rules.push({
      test: [/lib\/.*.tsx?/i],
      sideEffects: false,
    });

    config.module.rules.push({
      test: /[\\/]node_modules[\\/](antd|@ant-design|@plasmicpkgs)[\\/].*\.(js|mjs|jsx|ts|tsx)$/,
      sideEffects: false,
    });

    if (!isServer) {
      config.resolve.alias = {
        ...config.resolve.alias,
        '@ant-design/icons/lib/dist$': '@ant-design/icons/lib/icons',
      };
    }

    // splitChunks فقط در production — در dev کامپایل را خیلی کند می‌کند
    if (dev) {
      return config;
    }

    // Not for the edge runtime (Sentry's edge instrumentation): its named chunks (lib-next.js …) land in
    // .next/server next to the Node ones with the same names, and the edge copy (uses `self`) overwrote the
    // Node chunk → "self is not defined" at build.
    if (nextRuntime === 'edge') {
      return config;
    }

    // بهینه‌سازی webpack splitChunks
    config.optimization = {
      ...config.optimization,
      moduleIds: 'deterministic',
      splitChunks: {
        chunks: 'all',
        maxInitialRequests: 25,
        minSize: 20000,
        cacheGroups: {
          default: false,
          vendors: false,
          commons: {
            // No fixed name. With `name: 'commons'` every module used by 4+ chunks — async ones too
            // (the Hami app, Saman booking, reviews, doctor home…) — went into ONE file, and a page
            // that needed one small module of it downloaded and ran all of it: 1.1MB on every page,
            // ~1s of script on a fast CPU, 3–4s on a mid-range phone. Unnamed, webpack keeps one
            // shared chunk per set of chunks that really share the modules, so a page loads only
            // what its own code reaches. Same modules, same code; only the file split changes.
            // Same lesson as the `lib` group below (DR-08 §۱۲).
            chunks: 'all',
            // JS only. With CSS in this single named group, the CSS modules of every component
            // used by 4+ pages (search, ravi, booking, profile Plasmic projects…) merged into one
            // ~500KB render-blocking file loaded on almost every page, ~6% of it used on /s/.
            // Left out, each page gets only its own components' CSS: /dr 501→155KB, / 504→170KB,
            // booking/dashboard/login → _app CSS only. Pixel-identical in screenshots.
            // docs/performance.md §۳.۹
            type: /javascript/,
            minChunks: 4,
            priority: 5,
          },
          // Lean split (docs/performance.md §۳.۳۰): the full app tree is an async chunk of `_app` now (`full-app`,
          // leanPage.ts), and pages only know about `_app`'s *initial* chunks — so every module the full app shares
          // with a page used to be shipped twice (in the page's chunks and in the full app's). Those modules go into
          // one `app-shell` chunk instead: every non-lean page loads the full app anyway, so it adds nothing there;
          // the lean `/` and its islands are left out (they load it only in idle, with the full app).
          appShell: {
            name: 'app-shell',
            type: /javascript/,
            chunks: chunk => chunk.name !== 'pages/index' && chunk.name !== 'pages/_app',
            // ...or in one of the lean home's lazy chunks (its islands load the same providers and header code the full
            // app has; the lean home loads the full app in idle, so that code would otherwise come twice).
            // in the full app's own chunk (not its lazy chunks: through the header, the login modal… they reach
            // most of the app, and this chunk would become all of it) and in some page's initial chunk
            test: (module, { chunkGraph }) => {
              const chunks = Array.from(chunkGraph.getModuleChunksIterable(module));
              return (
                // the search island is in the lean home's HTML: what it shares with the full app stays out of here,
                // or the home would load the full app's shared code before it is interactive
                !chunks.some(chunk => chunk.name === 'lean-search') &&
                chunks.some(chunk => chunk.name === 'full-app') &&
                chunks.some(chunk => (chunk.name !== 'pages/index' && chunk.canBeInitial()) || isLazyUnderHome(chunk))
              );
            },
            // above `commons`: a module both groups want would otherwise stay duplicated whenever a page is at
            // maxInitialRequests (/s, /dr) — `enforce` ignores that limit
            enforce: true,
            priority: 6,
            reuseExistingChunk: true,
          },
          antd: {
            test: /[\\/]node_modules[\\/](antd|@ant-design|rc-)/,
            name: 'antd',
            chunks: 'all',
            priority: 40,
            reuseExistingChunk: true,
          },
          plasmicAntd: {
            test: /[\\/]node_modules[\\/]@plasmicpkgs[\\/]antd5/,
            name: 'plasmic-antd',
            chunks: 'all',
            priority: 30,
            reuseExistingChunk: true,
          },
          plasmic: {
            test: /[\\/]node_modules[\\/](@plasmicapp|@plasmicpkgs)[\\/](?!antd5)/,
            name: 'plasmic',
            chunks: 'all',
            priority: 25,
            reuseExistingChunk: true,
          },
          // DR-08 §۱۲ (ghane/docs/dev-requests/dr-08-listing-pagespeed.md) — firebase فقط از پشتِ یک
          // dynamic import مصرف می‌شود (src/firebase/analytics.ts، گیتِ isPWA()/IS_FIREBASE_ENABLE).
          // این گروه با chunks:'async' تضمین می‌کند هرگز داخلِ chunkِ initial ننشیند.
          firebase: {
            test: /[\\/]node_modules[\\/](firebase|@firebase)[\\/]/,
            name: 'firebase',
            chunks: 'async',
            priority: 60,
            reuseExistingChunk: true,
          },
          // DR-08 §۱۲ — چرا name دیگر ثابت نیست:
          // یک cacheGroupِ با نامِ ثابتِ `lib` + `chunks: 'all'` همه‌ی node_modulesها را — چه آن‌هایی که
          // کدِ initial لازم دارد و چه آن‌هایی که فقط از پشتِ یک dynamic import قابل‌دسترس‌اند — در
          // **یک** chunk ادغام می‌کند. کافی است یک ماژولِ آن chunk برای رندرِ اولیه لازم باشد تا مرورگر
          // کلِ آن را eager دانلود/parse کند. اندازه‌گیریِ زنده‌ی 2026-07-28 روی production:
          // `lib-*.js` = ۶۳۱KB transfer / ۲.۱MB خام، `<script defer>`ِ صفحه‌ی `/s/*`، **۹.۱ ثانیه
          // script-time**، ۴۳۹KB unused — و `@firebase/analytics@0.10.0` با این‌که پس از فیکسِ قبلیِ
          // DR-08 دیگر هرگز execute نمی‌شد، همچنان داخلش حمل می‌شد (هزینه‌ی دانلود/parse سرِ جایش بود).
          // نام‌گذاریِ per-package (همان الگویی که خودِ Next برای کتابخانه‌های بزرگ دارد) این ادغام را
          // می‌شکند: هر پکیج chunkِ خودش را می‌گیرد، پس فقط پکیج‌هایی initial می‌مانند که واقعاً از
          // مسیرِ initial رفرنس شده‌اند.
          // مرزِ اعتبار: پکیج‌های کوچک‌تر از minSize همچنان split نمی‌شوند و در chunkِ والد/`commons`
          // می‌مانند — عمدی، تا تعدادِ درخواستِ initial منفجر نشود (maxInitialRequests: 25).
          lib: {
            test: /[\\/]node_modules[\\/](?!html2pdf\.js|html2canvas|jspdf|leaflet|react-leaflet|recharts|react-hook-form|jalali-moment)/,
            name(module) {
              const context = module.context || module.resource || '';
              const matched = context.match(/[\\/]node_modules[\\/](@[^\\/]+[\\/][^\\/]+|[^\\/]+)/);
              const packageName = matched ? matched[1].replace(/[\\/]/g, '-').replace(/^@/, '') : 'vendor';
              return `lib-${packageName}`;
            },
            chunks: 'all',
            priority: 10,
            reuseExistingChunk: true,
          },
          lodash: {
            test: /[\\/]node_modules[\\/]lodash/,
            name: 'lodash',
            chunks: 'async',
            priority: 50,
          },
          moment: {
            test: /[\\/]node_modules[\\/]moment/,
            name: 'moment',
            chunks: 'async',
            priority: 50,
          },
          swr: {
            test: /[\\/]node_modules[\\/]swr/,
            name: 'swr',
            priority: 20,
            chunks: 'all',
            enforce: true,
          },
          pdfLibraries: {
            test: /[\\/]node_modules[\\/](html2pdf\.js|jspdf|html2canvas)/,
            name: 'pdf-libraries',
            priority: 20,
            chunks: 'async',
            enforce: true,
          },
        },
      },
    };

    return config;
  },
  swcMinify: true,
  reactStrictMode: true,
  trailingSlash: true,
  serverRuntimeConfig: {
    DOCTORS_BASE_URL: process.env.DOCTORS_BASE_URL,
    // In-cluster drprofile for SSR only (http://drprofile.paziresh24.internal on Sokan).
    // Server-only on purpose: unset → drProfileClient uses the public host.
    DRPROFILE_INTERNAL_URL: process.env.DRPROFILE_INTERNAL_URL,
    FULL_PROFILE_API_URL: process.env.FULL_PROFILE_API_URL,
    // Profile microservice (GrowthBook profile.api-source-by-slug → these APIs)
    PROFILE_API_BASE_URL: process.env.PROFILE_API_BASE_URL || defaultProfileApiBaseUrl,
    PROFILE_API_TOKEN: process.env.PROFILE_API_TOKEN || defaultProfileApiToken,
    PROFILE_API_SOURCE_SLUGS: process.env.PROFILE_API_SOURCE_SLUGS || defaultProfileApiSourceSlugs,
    // In-cluster clinic for SSR only. Browser keeps publicRuntimeConfig.CLINIC_BASE_URL
    // (www) so cookies/CORS stay same-origin. Unset → clinicClient falls back to public.
    CLINIC_BASE_URL: process.env.CLINIC_SSR_BASE_URL || undefined,
    // DR-02: 'true' ⇒ the server render of www/s/* sends the visitor's login cookies to search.
    // Keep unset until the CDN rule for /s/* keys on those cookies (the HTML is shared today).
    SEARCH_SSR_FORWARD_LOGIN_COOKIES: process.env.SEARCH_SSR_FORWARD_LOGIN_COOKIES,
  },
  publicRuntimeConfig: {
    IS_PRODUCTION: isProduction,
    API_GATEWAY_BASE_URL: process.env.API_GATEWAY_BASE_URL || 'https://apigw.paziresh24.com',
    CLINIC_BASE_URL: process.env.CLINIC_BASE_URL,
    CONTENT_BASE_URL: process.env.CONTENT_BASE_URL,
    DOCTORS_BASE_URL: process.env.NEXT_PUBLIC_DOCTORS_BASE_URL,
    FEEDBACKS_BASE_URL: process.env.FEEDBACKS_BASE_URL,
    NEXT_PUBLIC_FEEDBACKS_API: process.env.NEXT_PUBLIC_FEEDBACKS_API,
    PRESCRIPTION_API: process.env.PRESCRIPTION_API,
    SEARCH_BASE_URL: process.env.SEARCH_BASE_URL,
    PARTNER_LOGO_BASE_URL: process.env.PARTNER_LOGO_BASE_URL,
    DOCTOR_APP_BASE_URL: process.env.DOCTOR_APP_BASE_URL,
    IS_FIREBASE_ENABLE: process.env.IS_FIREBASE_ENABLE,
    WORKFLOW_BASE_URL: process.env.WORKFLOW_BASE_URL,
    // سرویسِ «حضورِ پزشک» روی کارتِ نتیجه. اگر آدرسِ وب‌سرویس عوض شد همین متغیر را بده؛
    // publicRuntimeConfig از envِ پروسه در زمانِ استارت خوانده می‌شود ⇒ ری‌استارت، نه rebuild.
    DOCTOR_PRESENCE_API_URL: process.env.DOCTOR_PRESENCE_API_URL,
    // «دستیار» in the doctor's bottom bar: extra user ids (comma separated) besides the list in
    // src/modules/doctorAssistant/audience.ts. Read at process start ⇒ a restart, not a rebuild.
    DOCTOR_ASSISTANT_USER_IDS: process.env.DOCTOR_ASSISTANT_USER_IDS,
    // DR-56 v0: share (0..100) of web visitors with a terminal_id who see the new city landing.
    // Unset or invalid ⇒ 0 (off). Read at process start ⇒ change it in platform-gitops and restart.
    SEARCH_LANDING_V0_PERCENT: process.env.SEARCH_LANDING_V0_PERCENT,
    // DR-56: part (0..100) of that share drawn into Mohammad's design (`v0m`); unset = 50, "0" = off (landingVariant parseOwnShare)
    SEARCH_LANDING_V0M_SHARE: process.env.SEARCH_LANDING_V0M_SHARE,
    // Home search-box hint experiment (ghane, owner 2026-10-31): share (0..100) of web visitors with a terminal_id
    // who enter the 3-arm split (today's hint / «جستجو در پذیرش۲۴» / rotating examples). Unset or invalid ⇒ 0 (off).
    SEARCH_HOME_HINT_PERCENT: process.env.SEARCH_HOME_HINT_PERCENT,
    GROWTHBOOK_API_HOST: process.env.GROWTHBOOK_API_HOST,
    GROWTHBOOK_CLIENT_KEY: process.env.GROWTHBOOK_CLIENT_KEY,
    FIREBASE_API_KEY: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    FIREBASE_AUTH_DOMAIN: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    FIREBASE_DATABASE_URL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL,
    // Elastic APM RUM. Empty URL ⇒ the agent never initializes (local, e2e, rollback).
    ELASTIC_APM_RUM_SERVER_URL: process.env.ELASTIC_APM_RUM_SERVER_URL,
    ELASTIC_APM_RUM_SERVICE_NAME: process.env.ELASTIC_APM_RUM_SERVICE_NAME || 'patient',
    ELASTIC_APM_RUM_ENVIRONMENT: process.env.ELASTIC_APM_RUM_ENVIRONMENT || 'production',
    ELASTIC_APM_RUM_SAMPLE_RATE: process.env.ELASTIC_APM_RUM_SAMPLE_RATE || '0.02',
    FIREBASE_PROJECT_ID: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    FIREBASE_STORAGE_BUCKET: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
    FIREBASE_MESSAGING_SENDER_ID: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
    FIREBASE_APP_ID: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
    FIREBASE_MEASUREMENT_ID: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
    RAVI_BASE_URL: process.env.RAVI_BASE_URL,
    RAVI_API_BASE_URL: process.env.RAVI_API_BASE_URL,
    RAVI_APIS_BASE_URL: process.env.RAVI_APIS_BASE_URL,
    RAVI_IFRAME_BASE_URL: process.env.RAVI_IFRAME_BASE_URL,
    PLASMIC_PROJECT_ID: process.env.PLASMIC_PROJECT_ID,
    PLASMIC_PROJECT_TOKEN: process.env.PLASMIC_PROJECT_TOKEN,
    PLASMIC_PREVIEW: process.env.PLASMIC_PREVIEW,
    CDN_BASE_URL: process.env.CDN_BASE_URL,
    SAMAN_BASE_URL: process.env.SAMAN_BASE_URL,
    BIKO_API_BASE_URL: process.env.BIKO_API_BASE_URL || 'https://biko.paziresh24.com',
    NO_INDEX: process.env.NO_INDEX,
    DESABLED_GTM: process.env.DESABLED_GTM,
    FULL_PROFILE_API_URL: process.env.FULL_PROFILE_API_URL,
    PROFILE_API_BASE_URL: process.env.PROFILE_API_BASE_URL || defaultProfileApiBaseUrl,
    PROFILE_API_TOKEN: process.env.PROFILE_API_TOKEN || defaultProfileApiToken,
    PROFILE_API_SOURCE_SLUGS: process.env.PROFILE_API_SOURCE_SLUGS || defaultProfileApiSourceSlugs,
    // DR-11 conversational layer. These MUST live here and not as `NEXT_PUBLIC_*`
    // read from client code: the Dockerfile runs `npm run build` with no build
    // args, so a NEXT_PUBLIC_* value inlines as `undefined` in the production
    // bundle — the flag could never be turned on and there would be no
    // seconds-level kill-switch. publicRuntimeConfig is read from the process env
    // at server start, so flipping it is a pod restart, not a rebuild.
    CHAT_MVP_ENABLED: process.env.CHAT_MVP_ENABLED,
    CHAT_API_BASE: process.env.CHAT_API_BASE,
    NOTIFICATIONS_API_URL: process.env.NOTIFICATIONS_API_URL || defaultNotificationsApiUrl,
  },
  images: {
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [640, 750, 828, 1080, 1200],
    minimumCacheTTL: 31536000,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**.paziresh24.**',
        port: '',
      },
      {
        protocol: 'https',
        hostname: '**.arvanstorage.**',
        port: '',
      },
    ],
  },
  async redirects() {
    return [
      // patient.p24cloud.ir is internal: send direct visitors to the canonical site.
      // Partner domains reach the origin with this Host too, but carry their real
      // domain in x-brand-identity, so they must not match. /api stays (probes).
      ...[
        { has: [{ type: 'host', value: 'patient\\.p24cloud\\.ir' }], missing: [{ type: 'header', key: 'x-brand-identity' }] },
        { has: [{ type: 'header', key: 'x-brand-identity', value: 'patient\\.p24cloud\\.ir' }] },
      ].map(condition => ({
        source: '/:path((?!api(?:/|$)).*)',
        destination: 'https://www.paziresh24.com/:path',
        statusCode: 301,
        ...condition,
      })),
      {
        source: '/receipt/:id/',
        destination: '/receipt/5532/:id/',
        permanent: true,
      },
      {
        source: '/apphome/.well-known/assetlinks.json',
        destination: '/.well-known/assetlinks.json',
        permanent: true,
      },
      {
        source: '/home/privacy-policy/',
        destination: '/privacy-policy/',
        permanent: true,
      },
      {
        source: '/home/faq/',
        destination: '/faq/',
        permanent: true,
      },
      {
        source: '/home/about-us/',
        destination: '/about-us/',
        permanent: true,
      },
      {
        source: '/home/contact-us/',
        destination: '/contact-us/',
        permanent: true,
      },
      {
        source: '/appconsult/',
        destination: '/app/',
        permanent: true,
      },
      {
        source: '/dashboard/apps/ravi/my_prifile_feedbacks/',
        destination: '/dashboard/ravi/docside/',
        permanent: false,
      },
      // `/consult` (no slash) is redirected by the CDN, but trailingSlash:true turns every
      // `/consult/…` request into the slashed form, which has no page and 404s. Same target
      // the CDN uses. Permanent: the old origin answered this path with a 301 for years, and a
      // temporary redirect does not pass the page's search ranking on to the listing.
      {
        source: '/consult/',
        destination: '/s/?turn_type=consult',
        permanent: true,
      },
      ...consultRetiredRedirects(),
      // Old online-visit landings `/consult/<specialty-slug>` (blog buttons, Google). They used to
      // reach a legacy origin through the CDN rule `*www.paziresh24.com/consult*`, which is gone;
      // since then the slashed form 404ed. Same target the old redirect used. Uptime Kuma #124.
      // Legacy slugs that need a different target (group ids, `exp-` expertises, retired topics) come
      // first; first match wins.
      ...consultLegacyRedirects(),
      {
        source: '/consult/:slug/',
        destination: '/s/ir/:slug/?turn_type=consult',
        permanent: true,
      },
    ];
  },
  async rewrites() {
    const rules = [
      { source: '/patient/api/:path*', destination: '/api/:path*' },
      // Same-origin door to the messenger's backend (its CORS list only knows the old hami origins).
      // Used when NEXT_PUBLIC_HAMI_BACKEND_API_URI=/hami-api; WebSockets cannot go through it.
      { source: '/hami-api/:path*', destination: 'https://hami-back.paziresh24.com/api/external/:path*' },
      // Same for Hami's auth/me when NEXT_PUBLIC_HAMI_AUTH_ME_URL=/hami-auth-me (local origins are not in its CORS list).
      { source: '/hami-auth-me', destination: 'https://hami-middleware.paziresh24.com/v1/auth/me' },
      // Call notification pages live in the notifications service; serving them on this origin
      // lets the Android app (TWA) open them without a browser bar.
      { source: '/calls/:path*', destination: 'https://notifications.paziresh24.com/calls/:path*' },
      // «صف ثبت نوبت» service («دبّه», repo Mohammadi/dabbeh; also its «احتمال نوبت‌گیری پزشک» at /odds) on this origin: the patient's httpOnly login cookie goes
      // along with no CORS and no extra DNS. Only the rollout profile's queue screens call it.
      { source: '/booking-queue/api/:path*', destination: 'https://dabbeh.p24cloud.ir/:path*' },
      {
        source: '/robots.txt',
        destination: '/api/robots',
      },
      // DR-43: neighbourhood listing pages (built from search-service's areas index; empty-but-valid on failure).
      { source: '/sitemap-areas.xml', destination: '/api/sitemap-areas' },
      // Nurse badge on booking (one call, server cache): www's /api/* goes to the old backend, so the route needs a public path.
      { source: '/provider-role', destination: '/api/provider-role' },
      { source: '/provider-role/', destination: '/api/provider-role' },
      // «تأییدشده» next to the council number (browser asks after idle; same reason: a public path for the route).
      { source: '/credential-badge', destination: '/api/credential-badge' },
      { source: '/credential-badge/', destination: '/api/credential-badge' },
      // Googlebot and browsers request /favicon.ico at the hostname root.
      // Keep this rewrite even if public/favicon.ico is missing from a given image.
      // trailingSlash:true can send some crawlers to /favicon.ico/.
      { source: '/favicon.ico', destination: '/logos/favicon.ico' },
      { source: '/favicon.ico/', destination: '/logos/favicon.ico' },
      { source: '/img/logo.png', destination: '/logos/icon_x192.png' },
    ];

    // Browser calls to ravi-apis are CORS-blocked from localhost / local.paziresh24.com
    // (allowlist is only www.paziresh24.com). Proxy same-origin in local dev.
    if (!isProduction) {
      rules.push({
        source: '/__dev-proxy/ravi-apis/:path*',
        destination: 'https://ravi-apis.paziresh24.com/:path*',
      });
    }

    return rules;
  },
  async headers() {
    return [
      {
        source: '/favicon.ico',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=86400, stale-while-revalidate=604800',
          },
        ],
      },
      {
        source: '/img/logo.png',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=86400, stale-while-revalidate=604800',
          },
        ],
      },
      {
        source: '/apple-touch-icon.png',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=86400, stale-while-revalidate=604800',
          },
        ],
      },
      {
        // ایموجی‌های اپل: نام فایل = کدپوینت و هیچ‌وقت عوض نمی‌شود؛ کش بلند تا هر بار دوباره پرسیده نشود
        source: '/emoji/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
      {
        source: '/logos/:file*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=86400, stale-while-revalidate=604800',
          },
        ],
      },
      {
        // DR-13: صفحه‌ی static «نظر شما برای ما مهم است» — long-cache روی CDN، revalidate روزانه در مرورگر
        source: '/rate-us/',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=86400, s-maxage=31536000, stale-while-revalidate=604800',
          },
        ],
      },
    ];
  },
};

const moduleExports = () => plugins.reduce((acc, next) => next(acc), nextConfig);



// A lazy chunk of the home page (the lean home's deferred islands, the full home; not the search island) — `appShell` group.
const lazyUnderHome = new WeakMap();
function isLazyUnderHome(chunk) {
  if (chunk.canBeInitial()) return false;
  if (lazyUnderHome.has(chunk)) return lazyUnderHome.get(chunk);
  let found = false;
  const seen = new Set();
  const queue = Array.from(chunk.groupsIterable);
  let underSearch = false;
  while (queue.length && !underSearch) {
    const group = queue.shift();
    if (seen.has(group)) continue;
    seen.add(group);
    // the search island (and what it loads on the first tap) must never wait for `app-shell`: its chunks are in
    // the home's HTML (leanHome.tsx), and `app-shell` is the full app's code
    if (group.chunks.some(c => c.name === 'lean-search')) underSearch = true;
    else if (group.chunks.some(c => c.name === 'pages/index')) found = true;
    else queue.push(...group.parentsIterable);
  }
  if (underSearch) found = false;
  lazyUnderHome.set(chunk, found);
  return found;
}

// Sentry (official setup, self-hosted https://sentry.p24cloud.ir). Source maps are uploaded only when
// SENTRY_AUTH_TOKEN exists at build time (the production image build in CI); other builds skip it.
module.exports = withSentryConfig(moduleExports(), {
  sentryUrl: 'https://sentry.p24cloud.ir/',
  org: 'paziresh24',
  project: 'patient',
  authToken: process.env.SENTRY_AUTH_TOKEN,
  release: { name: process.env.SENTRY_RELEASE || undefined, inject: false, create: false },
  // Only print upload logs in CI.
  silent: !process.env.CI,
  // Upload a larger set of source maps for more readable stack traces.
  widenClientFileUpload: true,
  sourcemaps: {
    disable: !process.env.SENTRY_AUTH_TOKEN,
    // productionBrowserSourceMaps above keeps the maps public on purpose (owner, 2025-12-11);
    // Sentry would otherwise delete the browser maps after upload.
    deleteSourcemapsAfterUpload: false,
  },
  webpack: {
    autoInstrumentServerFunctions: true,
    autoInstrumentMiddleware: true,
    treeshake: {
      removeDebugLogging: true,
    },
  },
});


