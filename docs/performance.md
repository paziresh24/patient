# پرفورمنس اپ پذیرش۲۴ (patient)

> این سند حافظه‌ی تیم (و agentها) درباره‌ی سرعت اپه: چی فهمیدیم، چی ساختیم، قاعده‌ها چیه و بعدش چی.
> هر کاری روی سرعت کردی، همین‌جا بنویس. عددها رو با تاریخ بنویس، چون کهنه می‌شن.

---

## ۱. اصول (قبل از هر تغییری بخون)

1. **اول اندازه بگیر، بعد درست کن.** حدس «رفتن به سرور کُنده» فقط نصفش درست بود (بخش ۲). بدون عدد واقعی از گوشی کاربر، ممکنه یه هفته روی چیزی کار کنیم که ۱۰٪ مشکله.
2. **گوشی میان‌رده‌ی اندرویدی با اینترنت موبایل ملاک ماست، نه لپ‌تاپ ما.** ۹۹٪ ترافیک موبایله. CPU گوشی ۴ تا ۶ برابر کندتره و RTT شبکه‌ش چند برابر. هر عددی که روی دسکتاپ گرفتی رو با این ضریب ببین.
3. **هر ناوبری سه تا فاز داره و باید جدا دیده بشن:**
   - **شبکه‌ی قبل از جابه‌جایی:** `/_next/data/…json` و chunkهای JS. تا این تموم نشه صفحه‌ی قبلی یخ‌زده می‌مونه.
   - **رندر:** اجرای JS و رندر React و Plasmic روی main thread.
   - **داده‌ی بعد از رندر:** APIهای کلاینت (`drprofile`، `ravi`، `search`…) که کاربر در این فاصله skeleton می‌بینه.
4. **تپ کاربر باید فوراً جواب بگیره.** حتی اگه داده هنوز نرسیده، یه چیزی (skeleton یا progress) باید همون لحظه تکون بخوره.
5. **مانیتورینگ هیچ‌وقت نباید تجربه‌ی کاربر رو خراب کنه.** همه‌چیز fire-and-forget باشه، خطا بی‌صدا رد بشه، و بعد از paint اجرا بشه.
6. **حریم خصوصی:** توی متریک‌ها slug، مسیر کامل یا query string نمی‌فرستیم. فقط template route (`/dr/[slug]`). اینکه بیمار کدوم دکتر یا تخصص رو دیده، داده‌ی حساسه (قاعده‌ی `ghane/analytics-events-map`).
7. **کش فقط برای جوابی که به کاربر و درخواست وابسته نیست.** هر جوابی که به کوکی یا هویت کاربر بستگی داره، `public` نمی‌شه.

---

## ۲. تشخیص: چرا جابه‌جایی بین صفحه‌ها کُنده؟ (۱۴۰۵/۰۷/۰۴ — 2026-09-26)

### مکانیزم

- اپ **pages router**ه و تقریباً همه‌ی صفحه‌ها (حدود ۶۰ تا) `getServerSideProps` دارن. توی pages router، `router.push` **قبل از اینکه صفحه رو عوض کنه** منتظر `GET /_next/data/<buildId>/fa/<path>.json` می‌مونه. تا جواب نیاد، کاربر صفحه‌ی قبلی رو یخ‌زده می‌بینه (فقط نوار nprogress).
- بیشتر این `getServerSideProps`ها با `withCSR` (`src/common/hoc/withCsr.ts`) پیچیده شدن. این HOC توی ناوبری کلاینت **props خالی** برمی‌گردونه. یعنی رفت‌وبرگشت به سرور عملاً فایده‌ای نداره.
- **چرا اصلاً `getServerSideProps` خالی دارن؟** چون Next برای صفحه‌های static (automatic static optimization) مقدار `publicRuntimeConfig` رو پر نمی‌کنه، و ۶۸ فایل به اون وابسته‌ن. این باگ یه بار روی پروداکشن خورده؛ کامنت بالای `src/pages/yara/index.tsx` رو ببین. پس GSSP خالی فقط برای اینه که صفحه dynamic بمونه.
- قبل از این کار، جواب این درخواست `Cache-Control: private, no-cache, no-store` داشت. یعنی مرورگر هیچ‌وقت کشش نمی‌کرد، حتی برای برگشتن به صفحه‌ی قبلی (Back).
- `next/link` روی hover یا touch، `router.prefetch` صدا می‌زنه. ولی برای صفحه‌های SSP **فقط JS** رو prefetch می‌کنه. به‌خاطر وجود `middleware.ts` هم یه درخواست data با `x-middleware-prefetch: 1` می‌فرسته که سرور عمداً با `{}` و `x-middleware-skip` جواب می‌ده، که عملاً درخواست هدررفته‌ست.

### اندازه‌گیری روی پروداکشن (دسکتاپ و اینترنت خوب، ناوبری کلاینت)

| مسیر | کل | شبکه | رندر بعد از رسیدن داده | بلندترین long task |
|---|---|---|---|---|
| ← `/s/` | ۴۹۰ تا ۵۵۰ms | ۵۰ تا ۸۰ms | **۴۴۰ تا ۴۷۵ms** | **حدود ۳۰۰ms** |
| ← `/dr/[slug]` | ۲۰۰ تا ۲۴۰ms | ۲۰ تا ۳۰ms | **۱۸۰ تا ۲۱۵ms** | حدود ۱۰۰ms |
| ← `/patient/appointments` | حدود ۹۵ms | حدود ۵۵ms | حدود ۴۰ms | ۰ |
| ← `/` | حدود ۱۴۰ms | حدود ۷۰ms | حدود ۷۰ms | حدود ۷۰ms |

- پردازش سمت سرور برای درخواست data تقریباً صفره (`x-envoy-upstream-service-time: 4–5ms`)، و TTFBش با `robots.txt` یکیه. پس **خود سرور کُند نیست؛ هزینه، رفت‌وبرگشت شبکه‌ست** که روی موبایل چند برابر می‌شه.
- **بخش بزرگ‌تر هزینه، رندره.** مخصوصاً سرچ با یه long task حدود ۳۰۰ms. روی گوشی میان‌رده (×۴ تا ×۶) احتمالاً ۱.۵ تا ۲ ثانیه می‌شه. این هنوز برآورده؛ عدد واقعی از RUM میاد (بخش ۳.۱).
- ترتیب اتفاق‌ها سریاله: data، بعد رندر، بعد APIهای کلاینت. دو تا موج انتظار پشت سر هم.

### استثناها: صفحه‌هایی که روی ناوبری کلاینت واقعاً کار سرور دارن

- `withServerUtils` بدون `withCSR`: `center/[slug]`، `faq`، `about-us`، `contact-us`، `privacy-policy`، `go`، `app`، و صفحه‌های هم‌دست `_/apps`، `_/myapps`، `_/services`، `_/pricing/calculator`، `_/[app_key]/[...params]`. همه‌شون GrowthBook رو لود می‌کنن (timeout ۵۰۰ms).
- `/dr/[slug]` برای دکترهای allowlist میکروسرویس پروفایل: SSR کامل حتی روی ناوبری کلاینت (تصمیم عمدی؛ کامنت `getProfileServerSideProps.ts`).
- `/chat` و `/yara`: GSSP بدون `withCSR` (پیش‌فرض `no-store`).

---

## ۳. چیزهایی که ساختیم

### ۳.۱ RUM جابه‌جایی صفحه‌ها (`route_transition`)

- کد: `src/common/services/rum/routeTransition.ts`، که از `src/common/components/layouts/NavigationPerf.tsx` توی `_app` سوار می‌شه.
- هر ناوبری کلاینت رو از `routeChangeStart` تا `routeChangeComplete` می‌گیره و فازها رو جدا می‌کنه:

| فیلد | معنی |
|---|---|
| `total_ms` | start تا complete (Next صفحه‌ی جدید رو رندر کرده) |
| `paint_ms` | start تا فریم بعد از complete (تقریباً اولین paint) |
| `data_ms` / `data_source` | پایان درخواست `/_next/data`؛ منبع: `network` یا `cache` یا `none` |
| `chunks_ms` / `chunks_count` | chunkهای JS که حین ناوبری لود شدن |
| `render_ms` | `total` منهای فاز شبکه، یعنی هزینه‌ی JS و رندر |
| `from_route` / `to_route` | **فقط template** (`/s/[[...params]]`)، بدون slug یا query |
| `device`، `connection`، `build_id`، `is_application`، `terminal_id` | برای برش‌زدن |

- مقصد: همون HEC و ایندکس `p24_web_vitals` روی `rokhdad-splunk-hec`، با `sourcetype=route_transition` و `event_group=route_transition`.
- نمونه‌برداری: `ROUTE_TRANSITION_SAMPLE_RATE = 0.25`، که یه بار برای هر page load تصمیم گرفته می‌شه. فقط وقتی `IS_PRODUCTION` روشنه.
- برای QA: با `localStorage.setItem('p24_rum_route_transition', '1')` نمونه‌برداری دور زده می‌شه. ⚠️ `IS_PRODUCTION` از `NODE_ENV` میاد، پس build پروداکشن روی لوکال هم **واقعاً** به Splunk می‌فرسته. موقع تست، `fetch` به `splunk-hec` رو توی صفحه stub کن.
- اگه تب مخفی باشه، `requestAnimationFrame` اجرا نمی‌شه. برای همین بعد از ۵۰۰ms رویداد با `paint_ms = null` فرستاده می‌شه. عددهای تب مخفی throttle‌شده‌ن؛ توی تحلیل، `paint_ms` خالی رو جدا کن.
- entryهای resource رو با `PerformanceObserver` جمع می‌کنیم، نه `getEntriesByType`. بافر ۲۵۰تایی resource توی سشن‌های طولانی پر می‌شه و دقیقاً همون entryهایی رو که لازم داریم دور می‌ریزه.

**کوئری‌های پیشنهادی Splunk:**

```spl
index=p24_web_vitals sourcetype=route_transition device=mobile shallow=false
| stats count p50(total_ms) p75(total_ms) p75(data_ms) p75(render_ms) by to_route
| sort - count
```

```spl
index=p24_web_vitals sourcetype=route_transition shallow=false
| stats count by to_route data_source
```

در کوئری دوم، سهم `cache` نشون می‌ده بخش ۳.۲ چقدر جواب داده.

### ۳.۲ حذف رفت‌وبرگشت بی‌فایده: کش جواب CSR و prefetch روی intent

**الف) کش جواب CSR** (`src/common/hoc/withCsr.ts`)

- توی شاخه‌ی CSR هدر `Cache-Control: public, max-age=31536000, s-maxage=31536000, immutable` ست می‌شه.
- چرا امنه: جواب این شاخه برای همه یکیه (فقط namespaceهای next-translate) و **buildId توی URL هست**، پس هر deploy خودش کش رو باطل می‌کنه.
- ⚠️ **قاعده:** هر وقت صفحه‌ای توی ناوبری کلاینت به داده‌ی کاربر یا درخواست نیاز داشت، **نباید** از `withCSR` رد بشه. `withCSR` باید همیشه بیرونی‌ترین wrapper بمونه، یعنی `withCSR(withServerUtils(...))` و نه برعکس. وگرنه `themeConfing` که از GrowthBook میاد برای یک سال کش می‌شه.

**ب) پوسته‌ی نرم پروفایل** (`getProfileServerSideProps.ts`)

- برای دکترهای غیر-allowlist، جواب CSR برابر `public, max-age=60, s-maxage=30, stale-while-revalidate=120` می‌شه. TTL کوتاهه چون allowlist و تم از GrowthBook میان و بدون deploy عوض می‌شن. سود اصلیش توی رفت و برگشت (Back/Forward) بین سرچ و پروفایل‌هاست.

**ج) prefetch داده روی intent** (`src/common/services/navigation/nextDataPrefetch.ts`)

- روی `touchstart` یا `mousedown`، یا hover بالای ۸۰ms روی یه لینک داخلی، **دقیقاً همون URLی** رو fetch می‌کنه که router چند صد میلی‌ثانیه بعد می‌خواد، با همون هدرها (`x-nextjs-data: 1`، `credentials: same-origin`). اگه جواب قابل‌کش باشه، fetch خود router از HTTP cache جواب می‌گیره.
- به state داخلی Next (مثل `router.sdc`) دست نمی‌زنیم؛ تنها اتصالمون HTTP cacheه.
- `buildNextDataHref` منطق Next 14.1 رو تقلید می‌کنه، یعنی `router.change()` و `pageLoader.getDataHref()`. ترتیب query مهمه: **اول پارامترهای URL، بعد پارامترهای route**. spec این تابع با URLهایی قفل شده که از پروداکشن ضبط شدن. ⚠️ **با ارتقای Next دوباره ضبط کن** و به‌جای دست‌بردن توی expectation، کد رو درست کن.
- این موارد رو رد می‌کنه: لینک خارجی، `target=_blank`، `download`، `data-no-data-prefetch`، صفحه‌ی فعلی، صفحه‌های SSG (خود Next prefetchشون می‌کنه)، Save-Data، و templateهایی که یه بار `no-store` جواب دادن (پس روی `/chat` و مشابهش دوباره تلاش نمی‌کنه).

**اثر مورد انتظار:** Back/Forward و بازدید تکراری هر صفحه‌ی `withCSR`، بدون شبکه. اولین بازدید، اگه کاربر قبلش لینک رو لمس کرده باشه (که همیشه می‌کنه)، به‌جای یه RTT کامل فقط باقی‌مونده‌ش رو منتظر می‌مونه. **اثر روی رندر: هیچی.** رندر یه مسئله‌ی جداست (بخش ۴).

**تأیید روی build پروداکشن لوکال (2026-09-26):**

- هدرها: صفحه‌های `withCSR` (`/`، `/s`، `/patient/appointments`) جوابشون `public, …, immutable` بود. HTML کامل و `faq` (بدون `withCSR`) مثل قبل `no-store` موندن. bail مربوط به prefetch هم `no-store` بود. `Set-Cookie` هم نداشتن.
- سرچ ← پروفایل با touch: prefetch حدود ۳۶۰ms از شبکه گرفت، و fetch خود router موقع کلیک **۴ms از کش** جواب گرفت (`transferSize=0`).
- Back/Forward: بعد از اولین بار، هر دو جهت از کش حدود ۳ms.

### چطور بعد از deploy چک کنیم

```bash
curl -sI -H "x-nextjs-data: 1" "https://www.paziresh24.com/_next/data/<buildId>/fa/patient/appointments.json" | grep -i cache-control
```

جواب باید `public, max-age=31536000, …, immutable` باشه. buildId رو از `__NEXT_DATA__.buildId` صفحه بردار. یادت باشه `/fa/` توی مسیر لازمه؛ بدونش 404 می‌گیری.

توی DevTools، زیر Network، بعد از یه بار رفت و برگشت: درخواست `…json` باید `(disk cache)` یا `(memory cache)` نشون بده. توی Splunk هم `data_source=cache` باید بالا بره.

---

## ۳.۳ پروفایل موبایل: رندر سرچ مقصر اصلیه (2026-09-26)

**روش:** Playwright و Chrome با viewport ‏412×915، touch، UA اندروید، CPU throttle ×4 (میان‌رده) و ×6 (ضعیف)، روی build پروداکشن لوکال. JS profile با source map پروداکشن (`productionBrowserSourceMaps: true`) به فایل اصلی برگردونده شد و trace هم با CDP گرفته شد. اسکریپت‌ها موقتی بودن؛ روشش همینه.

**زمان از لمس تا paint (میانه‌ی ۳ بار):**

| جابه‌جایی | CPU ×4 | CPU ×6 | سهم شبکه |
|---|---|---|---|
| سرچ ← پروفایل | **حدود ۱.۵ ثانیه** | **حدود ۲.۸ ثانیه** | کم (سرور لوکال) |
| پروفایل ← سرچ (Back) | **حدود ۵.۲ ثانیه** | **حدود ۱۰ ثانیه** | حدود ۱۳ تا ۴۰ms |

بلندترین long task در برگشت به سرچ: حدود ۲.۲ ثانیه (×4) و ۴.۳ ثانیه (×6). یعنی گوشی چند ثانیه کامل قفل می‌مونه. **شبکه اینجا تقریباً هیچ سهمی نداره؛ مسئله ۱۰۰٪ رندره.**

**ساختار صفحه‌ی سرچ موبایل:** ۲۰ کارت پزشک رندر می‌شه ولی **فقط ۲ تا توی صفحه‌ی گوشی جا می‌شن**. هر کارت **۴ تا Dialog** داره، که می‌شه ۸۰ Dialog که همه‌شون بسته‌ن. حدود ۲۵۰۰ نود DOM. **۱.۴MB CSS با حدود ۵۴۰۰ rule**، چون CSS هر ۱۷ پروژه‌ی Plasmic توی `_app.tsx` به‌صورت global import شده.

**main thread در ۶ ثانیه‌ی بعد از Back (×4):** ۵ ثانیه مشغول بود:
- JS حدود ۲.۴ ثانیه
- style recalc حدود ۶۲۰ms، **۸۷۴ بار**
- ۲۶۷ فریم layerize/commit/paint، حدود ۷۴۰ms

**زمان inclusive JS به تفکیک کامپوننت (×4):**

| کامپوننت | زمان | یادداشت |
|---|---|---|
| `PlasmicDialog` (fragment_design_system) | حدود ۷۰۰ms | ۸۰ نمونه‌ی بسته. wrapperش `.plasmic/Dialog.tsx` قابل‌ویرایشه |
| `PlasmicTagsRow` + `TagsRowSingleTagItem` | حدود ۷۰۰ms | |
| `PlasmicProductCard` | حدود ۴۴۰ms | |
| `PlasmicChip` | حدود ۲۰۰ms | |
| **nprogress** (`set`/`inc`/`done`) | **حدود ۵۰۰ms** | هر قدمش reflow اجباری کل صفحه (`bar.offsetWidth`) می‌زنه، و روی DOM بزرگ گرونه |
| runtime Plasmic (`createPlasmicElementProxy`، `mergeProps`، `useDollarState`) | حدود ۱.۵ ثانیه self | هزینه‌ی ذاتی هر نود Plasmic |

## ۳.۴ اصلاح اول رندر: رندر تدریجی کارت‌ها و نوار پیشرفت بدون reflow (2026-09-26)

**چی عوض شد:**

- **`useProgressiveMount`** (`src/common/hooks/useProgressiveMount.ts`) توی `.plasmic/ProductCard.tsx` استفاده شده. بعد از hydration، توی هر render pass فقط ۳ کارت اول همون لحظه رندر می‌شن و بقیه یه placeholder هم‌قد (۳۲۵px) می‌گیرن. placeholderها **بعد از paint، یکی‌یکی و هر فریم یکی** به کارت واقعی تبدیل می‌شن. SSR و hydration دست نخوردن: قبل از `markHydrated()` (توی `NavigationPerf`) همه‌چیز کامل رندر می‌شه، پس SEO و hydration مشکلی ندارن.
- **`RouteProgress`** دیگه nprogress نیست. فقط `data-state` رو عوض می‌کنه و حرکتش فقط انیمیشن CSS روی `transform`/`opacity`ه، که روی compositor اجرا می‌شه. CSSش در `src/styles/route-progress.css`ه. پکیج `nprogress` هنوز توی `package.json` مونده و بعداً باید پاکش کرد.

**نتیجه** (برگشت به سرچ، CPU ×4، ۵ بار متناوب برای هر build، میانه):

| متریک | قبل | بعد | تغییر |
|---|---|---|---|
| بلندترین قفل (maxLT) | ۳.۲ ثانیه | **۱.۰ ثانیه** | −۷۰٪ |
| مجموع بلاک (TBT) | ۵.۷ ثانیه | **۳.۰ ثانیه** | −۴۶٪ |
| اولین کارت دیده‌شده | ۷.۳ ثانیه | **۵.۸ ثانیه** | −۱.۵ ثانیه |
| `routeChangeComplete` | ۶.۵ ثانیه | ۵.۴ ثانیه | −۱.۱ ثانیه |
| همه‌ی کارت‌ها | ۷.۳ ثانیه | حدود ۹.۹ ثانیه | عمداً دیرتر، ولی زیر صفحه و بدون قفل |

**هنوز باقی مونده:** حدود ۴ تا ۵ ثانیه قبل از commit، که main thread **صددرصد** مشغوله: حدود ۲.۵ ثانیه JS و حدود ۰.۵ ثانیه style، و بقیه کار فریم. این دیگه کارت‌ها نیستن، هزینه‌ی کلی رندر صفحه‌ی Plasmic و CSS سراسریه. قدم‌های 4.3 و 4.4 نقشه‌ی راه.

**محدودیت شناخته‌شده:** Next توی pages router ناوبری رو داخل `startTransition` رندر می‌کنه، که interruptible و time-sliced ه. وقتی render دوباره شروع می‌شه، initializer مربوط به `useState` دوباره اجرا می‌شه و ممکنه بودجه‌ی ۳ کارت خرج بشه. اون‌وقت گاهی حتی کارت اول هم placeholder می‌شه و یه فریم بعد میاد. توی اندازه‌گیری‌ها اثرش ۱۰۰ تا ۴۰۰ms بود، و یه بار ۱.۲ ثانیه.

**روش مقایسه‌ی منصفانه:** build پایه رو توی یه git worktree جدا (با junction به `node_modules`) روی پورت ۳۴۴۴ بالا آوردیم و build جدید رو روی ۳۴۴۳، و اجراها رو **یکی در میون** گرفتیم. ⚠️ اجراهای پشت سر هم با فاصله‌ی کم گمراه‌کننده‌ن. صف upgrade صفحه‌ی قبلی هنوز در حال اجراست و با ناوبری بعدی رقابت می‌کنه، و اولش شبیه regression به نظر رسید.

## ۳.۵ زنده نگه داشتن صفحه‌ی سرچ (keep-alive) (2026-09-26)

**ایده:** وقتی کاربر از سرچ به پروفایل می‌ره، صفحه‌ی سرچ رو دور نمی‌ریزیم؛ فقط مخفیش می‌کنیم (`display: none`). با Back همون صفحه دوباره نشون داده می‌شه، بدون ساختن دوباره، با همون نتایج و همون جای اسکرول. کد در `src/common/components/layouts/KeepAlivePages.tsx`ه و فعلاً فقط برای `/s/[[...params]]` (`KEEP_ALIVE_ROUTES`). بعد از ۱۰ دقیقه مخفی ماندن، موقع برگشت از نو ساخته می‌شه.

**نتیجه** (CPU ×4، موبایل، میانه‌ی ۴ اجرا):

| | فقط رندر تدریجی (۳.۴) | با keep-alive |
|---|---|---|
| **برگشت به سرچ** | حدود ۵.۴ ثانیه | **حدود ۱.۶ ثانیه** |
| سرچ ← پروفایل | حدود ۱.۲ تا ۱.۶ ثانیه | حدود ۱.۵ ثانیه، بدون تغییر |
| سرچ ← پروفایل ← نوبت‌های من ← Back ← Back | — | حدود ۱.۱ ثانیه |

**درستی (تست‌شده):**
- `<Head>` صفحه‌ی مخفی از head سند بیرون می‌ره (یه head manager بی‌اثر می‌گیره). title، canonical و robots پروفایل درستن و با Back مال سرچ برمی‌گرده.
- صفحه‌ی مخفی هیچ درخواست سرچی نمی‌فرسته، چون router اون صفحه snapshot آدرس خودش رو می‌بینه.
- جای اسکرول دقیق برمی‌گرده.
- سرچ جدید (فیلتر یا شهر دیگه) مثل قبل کار می‌کنه.

### تله‌هایی که پیدا شد (هر کدوم یه بار همه‌چیز رو خراب کرد)

1. **`'beforePopState' in router`:** `next/link` با همین تشخیص می‌ده pages router هست یا app router. router جعلی باید Proxy روی **خود router واقعی** باشه، نه `{}`. وگرنه با هر لمس کارت، hard navigation به 404 `/s/[[...params]]` می‌شد. تست regression داره.
2. **هویت context نباید عوض بشه.** عوض کردن value اون `RouterContext` هر `useRouter` و `next/link` داخل صفحه‌ی مخفی رو دوباره رندر می‌کرد (رفتن به پروفایل حدود ۱۱ ثانیه شد). router نگه‌داشته‌شده یه Proxy با هویت ثابته که وقتی صفحه دیده می‌شه مقدار زنده و وقتی مخفیه snapshot رو برمی‌گردونه.
3. **۱۸ context بالای صفحه با هر render اپ مقدار تازه می‌سازن**، حتی وقتی محتوا عوض نشده:
   - `GlobalActionsProvider` خود `@plasmicapp/host` اصلاً memo نداره.
   - `DataProvider`ها `data` رو inline می‌گیرن.
   - `GrowthBookProvider` مقدار `{growthbook}` رو هر بار از نو می‌سازه.
   
   این باعث می‌شد صفحه‌ی مخفی با هر ناوبری کامل رندر بشه. راه‌حل: **مرز پایدارسازی** (`StabilizeContexts`) برای `DataContext`، `GlobalActionsContext` و `GrowthBookContext`. مقدار قبلی نگه داشته می‌شه تا وقتی **محتوا** عوض نشده (تابع‌ها و instanceها با هویت مقایسه می‌شن، پس closure کهنه نمی‌مونه). وقتی صفحه مخفیه کامل منجمده، و **در render برگشت هم منجمده**، چون attributeهای GrowthBook صفحه‌ی قبلی یه لحظه هنوز سر جاشونن.
4. **دو منبع render بی‌خود در کل اپ** که از سرچشمه درست شدن (به همه‌ی صفحه‌ها سود می‌رسونه، نه فقط keep-alive):
   - `LoginModalProvider` تابع و value رو هر بار از نو می‌ساخت، و اکشن‌های Auth توی Plasmic هم به تبعش عوض می‌شدن. الان `useCallback`/`useMemo` داره.
   - `useCustomize.setCustomize` با هر ناوبری، حتی با محتوای یکسان، object تازه می‌ساخت و هر ۱۷ subscriber (layout، سرچ و…) دوباره رندر می‌شدن. الان اگه محتوا یکی باشه state رو دست نمی‌زنه.
5. **overlay بارگذاری سرچ** state ریشه‌ی صفحه بود و هر شروع یا پایان ناوبری کل صفحه رو رندر می‌کرد. به کامپوننت کوچیک خودش (`ProfileNavigationOverlay`) منتقل شد.

**اثر محصولی (مهم برای آمار):** تا امروز هر Back به سرچ صفحه رو از نو mount می‌کرد و رویداد `search_view` (و `search_card_view`) **با همون `query_id` دوباره** فرستاده می‌شد، چون ref که dedupe می‌کرد با remount ریست می‌شد. از این به بعد برگشت‌ها رویداد تکراری نمی‌فرستن، پس **تعداد `search_view` کم می‌شه**. این درست‌تره، ولی هر داشبوردی که روش حساب کرده باید این تغییر رو در نظر بگیره.

**ابزار عیب‌یابی:** برای پیدا کردن «کی دوباره رندر می‌شه» از `__REACT_DEVTOOLS_GLOBAL_HOOK__` (با `addInitScript` توی Playwright) استفاده کردیم و `fiber.dependencies` رو بین commitها مقایسه کردیم. این روش context مقصر رو دقیق نشون می‌ده.

**باقی‌مونده:** همون حدود ۱.۶ ثانیه‌ی برگشت هنوز کاملاً آنی نیست. `/_next/data` از کشه، پس احتمالاً بقیه‌ی contextهای ناپایدار (next-translate، image config) یا کار خود App مقصرن. می‌شه با همون ابزار ادامه داد.

---

## ۴. نقشه‌ی راه (به ترتیب اولویت)

| # | کار | وضعیت | یادداشت |
|---|---|---|---|
| 1 | RUM جابه‌جایی (۳.۱) | ✅ ساخته شد، منتظر deploy | یه هفته داده جمع کن، بعد p75 موبایل رو اینجا بنویس |
| 2 | کش CSR و prefetch روی intent (۳.۲) | ✅ ساخته شد، منتظر deploy | سهم `data_source=cache` رو دنبال کن |
| 3 | فیدبک فوری: skeleton صفحه‌ی مقصد روی `routeChangeStart` | ⏳ | الان فقط nprogress ۲ پیکسلی هست |
| 4 | ✅ **profile رندر موبایل** | انجام شد | بخش ۳.۳. مقصرها: کارت‌های خارج از صفحه، Dialogهای بسته، nprogress، و CSS سراسری |
| 4.1 | nprogress بدون reflow اجباری | ✅ branch `perf/mobile-render` | بخش ۳.۴. پاک کردن پکیج `nprogress` مونده |
| 4.2 | رندر تدریجی کارت‌های سرچ | ✅ branch `perf/mobile-render` | بخش ۳.۴. قدم بعدی احتمالی: `content-visibility: auto` برای کارت‌های بیرون از صفحه |
| 4.3 | Dialog تنبل: تا اولین باز شدن فقط trigger رندر بشه (توی `.plasmic/Dialog.tsx`) | ⏳ ریسک بصری | ۸۰ نمونه؛ کامپوننت design system سراسریه و باید ظاهر trigger دقیقاً حفظ بشه |
| 4.4 | CSS پروژه‌های Plasmic فقط در صفحه‌هایی که لازم دارن، نه global در `_app` | ⏳ بزرگ | ۱.۴MB و حدود ۵۴۰۰ rule روی هر style recalc |
| 4.5 | profile سرچ ← پروفایل (حدود ۱.۵ ثانیه در ×4) | ⏳ | هنوز تفکیک نشده |
| 5 | حذف `middleware.ts` بی‌اثر | ⏳ | هیچ کاری نمی‌کنه ولی روی هر درخواست اجرا می‌شه و رفتار prefetch رو هم عوض می‌کنه. قبلش چک کن کسی به `x-middleware-*` تکیه نکرده |
| 6 | کندن وابستگی به `publicRuntimeConfig` و حذف GSSP از صفحه‌های غیر-SEO | ⏳ بزرگ | مثلاً یه `config.js` که موقع بالا اومدن کانتینر از env ساخته می‌شه. بعدش `dashboard/*`، `patient/*`، `booking`، `factor`، `login`، `receipt` static می‌شن و روی ناوبری اصلاً سرور نمی‌رن. SSR فقط برای `/dr`، `/s`، `/center` و `/` می‌مونه |
| 7 | `withServerUtils` روی ناوبری کلاینت: GrowthBook برای هر درخواست | ⏳ | برای صفحه‌های بدون `withCSR` (بخش ۲، استثناها) |

---

## ۵. تله‌ها و درس‌ها

- **URL درخواست data پیشوند locale داره:** `/_next/data/<id>/fa/…json`. بدون `/fa`، 404.
- **`trailingSlash: true`** هست، ولی مسیر data اسلش آخر نداره (`/s/tehran/` تبدیل می‌شه به `/s/tehran.json?params=tehran`).
- **صفحه‌ی بدون data-fetching یعنی `publicRuntimeConfig` خالی.** هر صفحه‌ی جدید یا GSSP می‌خواد یا باید مطمئن باشی به runtime config وابسته نیست (`src/pages/yara/index.tsx`).
- **Next اگه `Cache-Control` رو خودت توی GSSP ست کنی، بهش احترام می‌ذاره**، وگرنه `private, no-store` می‌ذاره. CDN (ArvanCloud) هم `s-maxage` رو رعایت می‌کنه (`X-Cache: HIT` دیده شده).
- **جواب prefetchِ bail‌شده‌ی middleware `no-store`ه**، پس کش رو آلوده نمی‌کنه.
- **`getEntriesByType('resource')` توی سشن طولانی دروغ می‌گه** (بافرش پر می‌شه). از `PerformanceObserver` استفاده کن.
- اندازه‌گیری روی دسکتاپ فقط **نسبت** رو درست نشون می‌ده، نه عدد واقعی کاربر رو. دسکتاپ «۳۰۰ms» نشون داد؛ موبایل ×4 می‌شه «۵ ثانیه».
- **Playwright: `context.route()` کش HTTP رو خاموش می‌کنه.** اگه برای بلاک کردن Splunk از `route` استفاده کنی، همه‌ی درخواست‌ها «از شبکه» دیده می‌شن و فکر می‌کنی کش کار نمی‌کنه. به‌جاش `fetch` رو با `addInitScript` stub کن.

---

## ۶. تاریخچه

| تاریخ | چی | کجا |
|---|---|---|
| 2026-09-26 | تشخیص (بخش ۲)، RUM جابه‌جایی، کش CSR، کش پوسته‌ی پروفایل، prefetch روی intent | branch `perf/route-transitions`، MR !352 |
| 2026-09-26 | profile موبایل (۳.۳)، رندر تدریجی کارت‌ها و نوار پیشرفت بدون reflow (۳.۴) | branch `perf/mobile-render` |
| 2026-09-26 | keep-alive صفحه‌ی سرچ، پایدارسازی contextها، رفع render بی‌خود LoginModal و customize (۳.۵) | branch `perf/mobile-render` |
| قبل‌تر | DR-08: RUM برای Core Web Vitals صفحه‌های سرچ، lazy کردن firebase و GTM | `src/common/services/rum/webVitals.ts`، `_app.tsx` |
