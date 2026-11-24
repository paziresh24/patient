# پرفورمنس اپ پذیرش۲۴ (patient)

> 2026-11-09: شیت‌های جدید فیلتر موبایل (`src/modules/search/components/filters/mobileFilterSheet/`) فقط برای مرورگری که یک بار `?filter_sheet_navid=1` را باز کرده نمایش داده می‌شوند (localStorage + کوکی، تصمیم کاملاً سمت کلاینت و بعد از mount، پس SSR و کش برای همه یکسان است). کدشان با `next/dynamic` import می‌شود و برای بقیهٔ کاربران اصلاً دانلود نمی‌شود (حدود ۹KB فشرده؛ `singleFilterTitle` عمداً در فایل جداست تا import ثابت کل شیت را نیاورد). مسیر قدیمی (مودال `AdvancedSearch`) بدون تغییر است.

> 2026-10-18: «دبّه» (صف انتظار، `src/modules/dabbeh/`) فقط روی یک پروفایل (`DABBEH_ROLLOUT_SLUGS`) رول‌اوت شده و همه‌ی بازدیدکننده‌های همان پروفایل آن را می‌بینند (از ۲۰۲۶-۱۰-۱۸ عصر؛ قبلش فقط صاحبش)؛ ابزار تست فقط برای صاحبش (حساب همان پزشک یا دستگاهی که یک بار `?dabbeh=1` باز کرده): تصمیم کاملاً سمت کلاینت و بعد از mount است، پس SSR و کش ناوبری پروفایل برای همه یکسان می‌ماند. برای بقیه‌ی کاربران «نوبت‌های من» کد دبّه را اصلاً دانلود نمی‌کند (`useDabbehOnDevice` فقط localStorage را می‌خواند و کارت‌ها با `dynamic` می‌آیند)؛ شیت پروفایل هم با `dynamic` و بعد از کلیک. تصویرهای صف SVG درون‌خطی‌اند (`components/scene/scenes.ts`) و فقط در همان چانک‌ها لود می‌شوند. صفحه‌های `/booking-queue/checkout` و `/booking-queue/receipt` (آدرس قدیمی `/dabbeh/*` فقط redirect است) همان `withCSR(withServerUtils(...))` (`withCSR` بیرونی‌ترین) را دارند و بدون وضعیت محلی به خانه برمی‌گردند. بک‌اند ندارد؛ وضعیت در localStorage (`dabbeh-state`) و پرداخت فعلاً بدون درگاه موفق می‌شود. باکس پروفایل فقط روی همان پروفایل و فقط اگر `APPOINTMENT_ODDS_API_URL` تنظیم باشد یک GET بعد از mount به سرویس احتمال نوبت می‌زند، بدون پرچم ورود در آدرس تا جواب قابل‌کش بماند (قاعده‌ی ۷).

> 2026-10-03: فاکتور ویزیت آنلاین همان پوستهٔ قبلی را در زمان بررسی وضعیت نشان می‌دهد. شیتِ ویزیت غیرفعال روی همان فاکتور باز می‌شود؛ ورود، قیمت و اقدام پرداخت تا تأیید تازهٔ مرکز و خدمت فعال نمی‌شوند. خطای درخواست با غیرفعال‌بودن پزشک اشتباه گرفته نمی‌شود. تغییر در `withCSR` و کش ناوبری ندارد؛ بهبود سرعت یا تبدیل هنوز اندازه‌گیری نشده است.

> 2026-10-02: ساختار فیلدهای ورودی در `src/styles/fields.css` مشترک شد؛ مهاجرت فیلدهای قدیمی فقط کلاس CSS اضافه می‌کند و state یا چرخهٔ رندر Plasmic را تغییر نمی‌دهد. شناسهٔ برچسب و راهنمای TextField با `useId` ساخته می‌شود؛ رشد خودکار کادر پیام حفظ شده است. قواعد استفاده: `docs/fields.md`.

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
- `next/link` روی hover یا touch، `router.prefetch` صدا می‌زنه. ولی برای صفحه‌های SSP **فقط JS** رو prefetch می‌کنه. (قبلاً اینجا نوشته بودیم `middleware.ts` یه درخواست data بیهوده با `x-middleware-prefetch` می‌فرسته. **غلط بود:** اون فایل ریشه‌ی پروژه بود، ولی چون صفحه‌ها در `src/pages`ن Next فقط `src/middleware.ts` رو می‌شناسه. پس هیچ‌وقت کامپایل نشد: `middleware-manifest.json` خالیه و روی پروداکشن `self.__MIDDLEWARE_MATCHERS` برابر `[]`ه. 2026-09-28 حذف شد.)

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
- **`RouteProgress`** دیگه nprogress نیست. فقط `data-state` رو عوض می‌کنه و حرکتش فقط انیمیشن CSS روی `transform`/`opacity`ه، که روی compositor اجرا می‌شه. CSSش در `src/styles/route-progress.css`ه. پکیج `nprogress` هم از `package.json` پاک شد.
  - **بروزرسانی (2026-09-29):** نوار پیشرفت بالای صفحه کلاً حذف شد (کامپوننت `RouteProgress` و `route-progress.css` پاک شدن).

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

## ۳.۵ keep-alive صفحه‌ی سرچ، با آمار دست‌نخورده (2026-09-27)

**ایده:** وقتی کاربر از سرچ به پروفایل می‌ره، صفحه‌ی سرچ رو dispose نمی‌کنیم؛ فقط مخفیش می‌کنیم و با Back همون صفحه، با همون نتایج و همون اسکرول، دوباره نشون داده می‌شه. کد در `src/common/components/layouts/KeepAlivePages.tsx`ه و فقط `/s/[[...params]]` رو شامل می‌شه (`KEEP_ALIVE_ROUTES`). اگه صفحه بیشتر از ۱۰ دقیقه مخفی بمونه، موقع برگشت از نو ساخته می‌شه (تصمیم owner). برای مقایسه: قبل از keep-alive هم Back تا ۵ دقیقه (`cacheTime` پیش‌فرض react-query) نتیجه‌ی کش‌شده رو بدون fetch نشون می‌داد، چون کوئری سرچ `refetchOnMount: false` داره و `withCSR` در ناوبری کلاینت داده نمی‌ده.

**نتیجه** (CPU ×4، موبایل، ۶ اجرای یکی در میون با build پایه، روی سیستم شلوغ):

| برگشت به سرچ | قبل | بعد |
|---|---|---|
| اولین کارت روی صفحه | حدود ۸.۶ ثانیه | **حدود ۰.۳ ثانیه** |
| `routeChangeComplete` | حدود ۶.۸ ثانیه | **حدود ۲.۲ ثانیه** |
| بلندترین قفل | حدود ۱.۸ ثانیه | حدود ۱.۰ ثانیه |
| TBT | حدود ۶.۹ ثانیه | حدود ۲.۵ ثانیه |

### قاعده‌ی آمار (تصمیم owner)

**رویدادهای آماری نباید عوض بشن.** قبلاً هر Back صفحه رو دوباره mount می‌کرد، پس `search_view`، `search_card_view` و `stat` با همون `query_id` دوباره فرستاده می‌شدن. این رفتار عیناً حفظ شده:

- **`useKeepAliveShown`** (`src/common/hooks/useKeepAliveShown.ts`): سیگنال «صفحه دوباره نشون داده شد». یه subscription با هویت ثابته، نه state، تا باعث رندر نشه.
- **صفحه‌ی سرچ:** بدنه‌ی effect رویدادها بدون تغییر شد تابع `emitSearchView`. موقع برگشت، ref مربوط به dedupe ریست می‌شه و همین تابع دوباره اجرا می‌شه، دقیقاً مثل remount.
- **بلوک‌های `SideEffect onMount` توی Plasmic** (تگ Clarity، attributeهای GrowthBook، `top_suggested_card_view`) به تصمیم owner **دوباره اجرا نمی‌شن**.
- **تست برابری رویدادها:** همه‌ی رویدادها موقع «سرچ ← پروفایل ← Back» دو بار، روی build قبل و بعد، ضبط و مقایسه شدن. **رویدادها واقعاً فرستاده نمی‌شن:** `fetch` به Splunk و XHR به `/seapi/stat` توی صفحه ضبط و بلاک می‌شن. نتیجه **صفر تفاوت** بود، و محتوای `search_view` فیلد به فیلد یکسان بود.
- ⚠️ هر رویداد جدیدی که **موقع mount** صفحه‌ی سرچ فرستاده بشه، باید از `useKeepAliveShown` هم استفاده کنه.

### تله‌ها (هر کدوم یه بار همه‌چیز رو خراب کرد)

1. **`'beforePopState' in router`:** `next/link` با همین تشخیص می‌ده pages router هست یا app router. router نگه‌داشته‌شده باید Proxy روی **خود router واقعی** باشه. Proxy روی `{}` باعث hard navigation به 404 می‌شد.
2. **هویت context ثابت بمونه.** router نگه‌داشته‌شده یه Proxy با هویت ثابته؛ وقتی صفحه دیده می‌شه مقدار زنده و وقتی مخفیه snapshot رو برمی‌گردونه.
3. **contextهایی که با هر render اپ مقدار تازه می‌سازن** (`DataContext` و `GlobalActionsContext` پلاسمیک، `{growthbook}`): `StabilizeContexts` مقدار قبلی رو تا وقتی **محتوا** عوض نشده نگه می‌داره. GrowthBook بر اساس **مقدار ارزیابی‌شده‌ی فلگ‌ها** مقایسه می‌شه، نه attributeها.
4. **URL توی GrowthBook لحظه‌ای بین صفحه‌ها جابه‌جا می‌شه** (صفحه‌ی در حال ترک و `_app` هر دو ستش می‌کنن)، و فلگ‌های وابسته به URL همراهش جابه‌جا می‌شن (`new_onlinevisit_box`، `average-waiting-time-api`…). تا وقتی attribute `url` برابر `location.href` نیست، مقدار قبلی نگه داشته می‌شه (`growthbookUrlIsCurrent`). راه‌حل زمانی (پنجره‌ی ۱.۵ ثانیه‌ای) امتحان شد و روی گوشی کند جواب نداد.
5. **`display: none` بد بود.** مرورگر style و layout کل صفحه رو دور می‌ریخت و `handleSmoothScroll` خود Next (`getClientRects`) موقع برگشت یه forced layout حدود ۳ ثانیه‌ای می‌زد. **`content-visibility: hidden`** (`globals.css`) این state رو نگه می‌داره؛ برای مرورگرهای بدون پشتیبانی، fallback همون `display: none`ه.
6. **رندر مجدد خود `_app`** (به‌خاطر store کاربر، وضعیت شبکه و…) با `renderPage()` یه element تازه می‌ساخت و **کل صفحه** رو رندر می‌کرد. این علت قفل‌های ۶ تا ۱۴ ثانیه‌ای گاه‌به‌گاه بود. حالا تا وقتی `[Component, pageProps]` و URL عوض نشدن، همون element استفاده می‌شه (`pageInputs`).
7. **router نگه‌داشته‌شده باید روی router عمومی ساخته بشه، نه `props.router` در `_app`.** `props.router` نمونه‌ی کلاس `Router`ه و `push`/`replace` روی prototype هستن. `useSearchRouting` می‌نویسه `{ query, ...router } = useRouter()`، و object rest فقط propertyهای خود object رو کپی می‌کنه. پس `router.push` حذف می‌شد و **همه‌ی فیلترهای سرچ بی‌صدا خطا می‌دادن** (تست دستی لوکال پیداش کرد). حالا `live` از `RouterContext` خود Next خونده می‌شه، که همون نمونه‌ی عمومی `useRouter()`ه. spec: «wraps the public router».
8. **ابزار عیب‌یابی:** `__REACT_DEVTOOLS_GLOBAL_HOOK__` با `addInitScript` و مقایسه‌ی `fiber.dependencies` بین commitها. ⚠️ نصب این hook زمان‌بندی رو عوض می‌کنه و race گاه‌به‌گاه رو پنهان می‌کنه. outlierها رو با اسکریپت بدون hook و به تعداد کافی اجرا بشمار.

### حافظه، رندر خالص و تست e2e (2026-09-28، بعد از ریویو)

- **حافظه:** heap جاوااسکریپت روی صفحه‌ی پزشک بعد از GC، با و بدون keep-alive روی همون build (`scripts/perf/keep-alive-memory.js`، ۳ اجرا، کاملاً پایدار): **۱۸.۹ ← ۳۳.۹ مگابایت، یعنی حدود ۱۵ مگ بیشتر**. شمارنده‌ی DOM در هر دو حالت یکی بود و تفاوت DOM رو جدا نمی‌کنه.
- **گوشی کم‌حافظه:** اگه `navigator.deviceMemory ≤ 2` باشه، keep-alive خاموشه و Back مثل قبل از نو می‌سازه (`deviceCanKeepAlive`). Safari این عدد رو نمی‌ده، پس روی iPhone نگه داشته می‌شه.
- **رندر خالص:** رندر هیچ چیزی رو mutate نمی‌کنه. رکورد صفحه، snapshot روتر و زمان مخفی شدن فقط توی layout effect (بعد از commit) نوشته می‌شن. دیده شدن صفحه از خود روتر زنده (`pathname`) درمیاد و context‌ها با state پایدار می‌شن. تست StrictMode داره.
- **e2e:** `e2e/specs/search-back-keep-alive.spec.ts` چک می‌کنه: همون نتایج و اسکرول، نشت نکردن title، ناوبری بعد از Back، و حالت کم‌حافظه. ⚠️ `click` در Playwright اول عنصر رو به دید میاره و اسکرول رو عوض می‌کنه. کارتی رو بزن که قبلش به دیدش اسکرول کردی.

### render بی‌خود کل اپ که از سرچشمه درست شد

این‌ها به همه‌ی صفحه‌ها سود می‌رسونن:
- **`LoginModalProvider`:** تابع و value با `useCallback`/`useMemo` پایدار شدن.
- **`useCustomize.setCustomize`:** اگه محتوا یکی باشه، state رو دست نمی‌زنه.
- **overlay بارگذاری سرچ:** به کامپوننت کوچیک خودش (`ProfileNavigationOverlay`) منتقل شد.

## ۳.۶ داده‌ی واقعی RUM: بررسی ۲۴ ساعته (2026-09-27)

**فیلترهای درستی داده (همیشه این‌ها رو بزن):** `build_id=<build پروداکشن>`، `device=mobile`، `shallow=false` و `total_ms<30000`.
- **build:** ۳۷ رویداد از buildهای لوکال من توی Splunk پروداکشن نشت کرده بود (تست‌های پنل مرورگر بدون stub).
- **سقف ۳۰ ثانیه:** ۴۰ رویداد بالای ۳۰ ثانیه بودن (تا ۶۲۹ ثانیه)، احتمالاً تب پس‌زمینه یا گوشی خواب.

حدود ۱۲۷ هزار جابه‌جایی موبایل در ۲۴ ساعت.

**بر اساس مقصد:**

| مقصد | تعداد | p50 | p75 | p90 | p75 داده | p75 chunks | p75 رندر |
|---|---|---|---|---|---|---|---|
| `/dr/[slug]` | ۳۳٬۵۶۲ | ۳۷۱ms | ۶۳۹ms | ۱.۱۹ ثانیه | ۲۵۵ms | ۵۵۷ms | ۳۴۶ms |
| `/booking/[slug]` | ۳۰٬۴۶۱ | ۲۳۶ms | ۴۲۵ms | ۷۸۶ms | ۲۱۰ms | ۲۳۴ms | ۲۱۴ms |
| **`/s/[[...params]]`** | ۲۸٬۷۱۹ | **۸۸۲ms** | **۱.۵۴ ثانیه** | **۲.۶۴ ثانیه** | ۱۴۶ms | ۷۲۷ms | **۱.۲۲ ثانیه** |
| `/dashboard/appointments` | ۷٬۰۷۷ | ۲۷۴ms | ۵۲۰ms | ۱.۱۲ ثانیه | ۲۰۳ms | ۴۹۱ms | ۲۱۴ms |
| **`/center/[slug]`** | ۶٬۷۳۳ | **۱.۰۱ ثانیه** | **۱.۶۹ ثانیه** | **۲.۹۹ ثانیه** | ۴۳۷ms | **۱.۲۲ ثانیه** | ۸۴۱ms |

**بر اساس مسیر (از ← به):**

| مسیر | تعداد | p50 | p75 | p75 رندر |
|---|---|---|---|---|
| سرچ ← پروفایل | ۱۸٬۱۲۵ | ۴۲۹ms | ۷۵۰ms | ۳۷۲ms |
| پروفایل ← نوبت‌دهی | ۱۱٬۶۴۲ | ۳۵۵ms | ۶۰۱ms | ۲۳۲ms |
| **پروفایل ← سرچ (عمدتاً Back)** | **۱۱٬۴۰۹** | **۱.۲۰ ثانیه** | **۱.۹۳ ثانیه** | **۱.۶۵ ثانیه** |
| **سرچ ← سرچ (فیلتر یا شهر، غیر shallow)** | **۷٬۶۳۸** | **۸۵۵ms** | **۱.۵۵ ثانیه** | **۱.۳۶ ثانیه** |
| اپ‌هوم ← سرچ | ۴٬۸۳۰ | ۵۳۹ms | ۹۶۰ms | ۲۲۰ms |

**برداشت‌ها (بعد از بررسی دوباره):**
1. **گلوگاه اصلی، رندر صفحه‌ی سرچه، نه شبکه.** دو مسیر پرتکرار «برگشت به سرچ» و «تغییر فیلتر یا شهر روی خود سرچ» جمعاً حدود ۱۹ هزار بار در روز اتفاق می‌افتن و p75 رندرشون ۱.۴ تا ۱.۷ ثانیه‌ست. سهم داده p75 فقط ۱۴۶ms. نکته‌ی تازه اینه که **خود فیلتر زدن** هم به همین گرونیه، پس هر اصلاحی که رندر سرچ رو ارزون کنه روی هر دو اثر داره (و برخلاف keep-alive رویدادها رو هم عوض نمی‌کنه).
2. **`/center/[slug]`** کندترین مقصده (p75 ۱.۶۹ ثانیه). chunkهاش prefetch نمی‌شن (p75 ۱.۲۲ ثانیه، به‌طور میانگین ۳ chunk) و داده‌ش هر بار از سرور میاد (p75 ۴۳۷ms، چون `withCSR` نداره).
3. **کش MR !352 کار می‌کنه:** ۴۶.۶٪ ناوبری‌ها داده رو از کش گرفتن؛ p75 داده از کش ۱۲۴ms، در برابر ۲۸۶ms از شبکه.
4. **گوشی‌های واقعی از CPU ×4 سریع‌ترن.** شبیه‌سازی برای مقایسه‌ی قبل و بعد خوبه، نه برای عدد مطلق.

**ایراد اندازه‌گیری (✅ اصلاح شد در `30368e61`؛ `summarizeTransition` حالا فقط درخواست data مقصد رو می‌شمره):** در ۱.۶٪ رویدادهای `/dr` و **۴.۲٪ رویدادهای `/booking`**، `data_ms > total_ms` ه. علتش اینه که `summarizeTransition` **آخرین** درخواست `/_next/data` داخل پنجره رو برمی‌داره، که ممکنه prefetch یه لینک دیگه (مثلاً prefetch روی intent) وسط جابه‌جایی باشه. راه‌حل: درخواستی رو بردار که مسیرش با **URL مقصد** (`url` در `routeChangeStart`) یکیه. p75ها به‌خاطر درصد کم تقریباً تحت تأثیر نیستن، ولی `data_source` و `data_ms` اون رویدادها قابل اعتماد نیست.

**حجم:** حدود ۱۵۹ هزار رویداد در ۱۵ ساعت با نمونه‌برداری ۲۵٪. اگه لایسنس Splunk محدوده، `ROUTE_TRANSITION_SAMPLE_RATE` رو به ۰.۰۵ کم کن.

**خوندن داده از داخل مرورگر:** بعد از login، از داخل صفحه‌ی Splunk یه `POST /en-US/splunkd/__raw/services/search/jobs/export?output_mode=json` با هدر `X-Splunk-Form-Key` (از کوکی `splunkweb_csrf_token_8000`) بزن. فقط ردیف‌های `"preview": false` رو بخون، چون export اول ردیف‌های preview رو هم می‌فرسته و خوندن هر دو باعث دوباره‌شماری می‌شه (بار اول همین اشتباه رو کردم).

## ۳.۷ سرچ ← سرچ غیر shallow: پروفایل و اصلاح GrowthBook (2026-09-27)

**این جابه‌جایی از کجا میاد:** `changeRoute` (فیلترها، صفحه‌بندی) همیشه `shallow: true`ه. پس اون ۷٬۶۰۰ جابه‌جایی روزانه‌ی غیر shallow از **لینک‌ها و `router.push` مستقیم** میاد: انتخاب پیشنهاد توی باکس جستجو، چیپ‌های تخصص و شهر.

**پروفایل** (`scripts/perf/search-to-search-profile.js`، از `/s/tehran/` به `/s/tehran/cardiovascular/`، موبایل و CPU ×4، داده و chunk از قبل prefetch شده): `routeChangeComplete` حدود ۳.۵ تا ۷ ثانیه، TBT حدود ۷ تا ۱۰ ثانیه (خیلی نویزی).
- **حدود نصف زمان `(program)`ه**، یعنی کار native مرورگر (style recalc و layout). با بخش ۳.۳ جور درمیاد: CSS سراسری Plasmic (کار 4.4).
- JS: `@plasmicapp/react-web` حدود ۱۰٪، کامپوننت‌های Plasmic سرچ (`PlasmicSearchResults`، `PlasmicProductCard`) حدود ۸٪، react-dom حدود ۷٪.
- **داغ‌ترین تابع JS:** `growthbookGlobalContext.tsx` (map فلگ‌ها برای Plasmic).

**اصلاح:** این map با `reduce` و `{...previous}` ساخته می‌شد، یعنی برای هر فلگ کل object کپی می‌شد: O(n²) روی **۲۹۸ فلگ**، و توی یه جابه‌جایی چند بار از نو حساب می‌شه (هر `setAttributes` از `SideEffect`های Plasmic یه بار). حالا یه حلقه‌ی ساده‌ست.
- با payload واقعی GrowthBook: خروجی **دقیقاً یکسان**، هزینه‌ی هر بار محاسبه **۱۴ms ← ۴ms** روی دسکتاپ (روی CPU ×4 حدود ۵۶ ← ۱۶ms). روی همه‌ی صفحه‌ها اثر داره، نه فقط سرچ.
- **آمار:** فراخوانی‌های `isOn` و `getFeatureValue` همون تعداد و همون ترتیبن (این‌ها می‌تونن tracking آزمایش‌ها رو بفرستن). تعداد دفعات محاسبه هم عوض نشده.

**قدم بعدی:** کم کردن `(program)`، یعنی کار 4.4 (CSS Plasmic فقط در صفحه‌ی خودش). بزرگ‌ترین سهم باقی‌مونده همینه.

## ۳.۸ Dialog تنبل: تا اولین باز شدن فقط trigger (2026-09-27)

**مشکل:** هر کارت سرچ ۴ تا Dialog بسته داره (حدود ۸۰ تا در صفحه). Radix محتوای بسته رو mount نمی‌کنه، ولی هر نمونه باز هم ماشین state پلاسمیک (`useDollarState`) و درخت Root/Trigger/Portal/Presence رو اجرا می‌کرد، فقط برای نشون دادن یه trigger بسته.

**اصلاح** (`.plasmic/Dialog.tsx`، wrapper قابل‌ویرایش؛ فایل generate‌شده دست نخورده): تا وقتی `open` اولین بار true نشده، فقط trigger رندر می‌شه. **دقیقاً** همون کاری رو می‌کنه که `DialogTrigger asChild` در Radix: همون `Slot` (از `@radix-ui/react-slot@1.3.0`، همون نسخه‌ی Radix)، همون attributeها (`type`، `aria-haspopup`، `aria-expanded=false`، `data-state=closed`) و همون رفتار کلیک (اگه onClick خود trigger `preventDefault` کنه، باز نمی‌شه). کلیک، `onOpenChange(true)` رو صدا می‌زنه؛ والد `open` رو true می‌کنه و Dialog واقعی mount می‌شه و **از اون به بعد واقعی می‌مونه** (انیمیشن بستن، برگشت focus و بازشدن‌های بعدی دست‌نخورده).
- **فقط حالت امن تنبله:** `open` کنترل‌شده باشه (همه‌ی استفاده‌های Studio به state وصلش می‌کنن) و trigger یه element تکی و غیر Fragment باشه (Fragment توی div با classهای root پیچیده می‌شه)، یا `noTrigger`. هر حالت دیگه همون Dialog واقعی رو رندر می‌کنه.
- **آمار:** محتوای Dialog بسته قبلاً هم mount نمی‌شد، پس هیچ رویداد mount‌ای عوض نمی‌شه. trigger همون کامپوننت با همون props‌ه.

**بررسی:**
- markup همه‌ی triggerها روی `/s/tehran/cardiovascular/` قبل و بعد: **۳۸ تا، ۴ شکل، کاملاً یکسان**.
- باز کردن با تپ، بستن با Escape، باز کردن دوباره و بستن با دکمه‌ی X روی build واقعی کار می‌کنه.
- spec: `.plasmic/Dialog.spec.tsx` (۵ تست).
- خطاهای `Z` توی کنسول لوکال مال `setTerminal.ts`ن (API احراز هویت از localhost جواب نمی‌ده) و ربطی به این تغییر ندارن.

**نتیجه** (سرچ ← سرچ غیر shallow، CPU ×4، **پشت سر هم و نه یکی در میون**، به‌همراه اصلاح ۳.۷):

| | قبل (۵ اجرا) | بعد (۴ اجرا) |
|---|---|---|
| `routeChangeComplete` | ۳.۵ تا ۷.۲ ثانیه | **۱.۵ تا ۱.۹ ثانیه** |
| TBT | ۷.۰ تا ۱۰.۵ ثانیه | **۳.۰ تا ۳.۳ ثانیه** |
| کارت‌های mount‌شده بعد از ۶ ثانیه | ۳ تا ۹ از ۲۰ | **۲۰ از ۲۰** |

بازه‌ها هم‌پوشانی ندارن، ولی عدد دقیق رو بعد از deploy از RUM بخون (`to_route=/s/[[...params]]`، p75 `render_ms`).
## ۳.۹ CSS هر صفحه فقط مال خودش (2026-09-28)

**حدس اولیه غلط بود.** فرض این بود که ۱۷ فایل `plasmic.css` که در `_app` وارد می‌شن مقصر ۱.۴MB CSS هستن. ولی هر کدوم حدود ۲۰KB و ۷۰ rule ان (جمعاً حدود ۱۲٪).

**مقصر واقعی:** گروه `commons` در `splitChunks` (`next.config.js`) یه گروه **با اسم ثابت** با `minChunks: 4` و `chunks: 'all'`ه. هر ماژولی که ۴ صفحه یا بیشتر ازش استفاده کنن، **از جمله CSS moduleهای کامپوننت‌ها**، توی یه فایل می‌ره. نتیجه یه CSS مشترک ۵۰۰KB (سرچ ۱۱۲KB، ravi ۷۷KB، booking ۵۴KB، profile ۴۹KB…) بود که تقریباً همه‌ی صفحه‌ها لودش می‌کردن. روی `/s/` فقط حدود ۶٪ از ۵۱۰۰ ruleش به چیزی می‌خورد.

**اصلاح:** `type: /javascript/` روی گروه `commons`، تا CSS بیرون بمونه و هر صفحه فقط CSS کامپوننت‌های خودش رو بگیره.

| صفحه | CSS صفحه قبل | بعد |
|---|---|---|
| `/dr/[slug]` | ۵۰۱KB | ۱۵۵KB |
| `/` | ۵۰۴KB | ۱۷۰KB |
| `/center/[slug]` | ۵۰۱KB | ۱۷۸KB |
| `/booking`، `/dashboard/*`، `/login` | ۵۰۱KB | ۰ (فقط CSS `_app`) |
| `/s/[[...params]]` | ۵۰۱KB | ۵۰۱KB (خود صفحه همه‌ی این کامپوننت‌ها رو وارد می‌کنه؛ کار جدا) |

**بررسی:**
- screenshot تمام‌صفحه‌ی پروفایل، نوبت‌دهی و صفحه‌ی اصلی **پیکسل‌به‌پیکسل یکسان** بود. تفاوت سرچ فقط بنر با عکس‌های چرخشیه.
- زنجیره‌ی ناوبری کلاینت (خانه ← سرچ ← پروفایل ← نوبت‌دهی ← Back ← Back): هیچ کلاس Plasmic قابل‌مشاهده‌ای بدون rule نموند. فقط sheetهای فعال شمرده شدن، چون Next CSS صفحه‌ی قبلی رو با `media="x"` غیرفعال می‌کنه نه حذف.
- زمان سرچ ← پروفایل روی CPU ×4 (۶ اجرا، یکی در میون): میانه حدود ۱۰ تا ۱۵٪ بهتر، ولی بازه‌ها هم‌پوشانی دارن. سود قطعی، **CSS render-blocking کمتر در اولین لود** صفحه‌هاست؛ بعد از deploy از Web Vitals (LCP/FCP صفحه‌ی `/dr`) بخون.

## ۳.۱۰ رجیستری Fragment دیگه همه‌ی پروژه‌های Plasmic رو به صفحه نمی‌کشه (2026-09-28)

**مشکل:** CSS صفحه‌ی سرچ بعد از ۳.۹ هم ۵۰۱KB موند، و شامل CSS نوبت‌دهی، پروفایل، ravi، factor و risman بود. علتش `src/common/fragment/components.tsx` بود. خود کامپوننت‌ها با `dynamic()` لود می‌شدن، ولی `Plasmic<X>__ArgProps` همه‌شون **استاتیک** import می‌شد. این لیست‌ها آرایه‌ی runtime هستن، نه فقط type، پس build حذفشون نمی‌کنه. در نتیجه هر ماژول کامپوننت با CSS moduleهاش وارد گراف استاتیک هر صفحه‌ای می‌شد که `<Fragment/>` داره.

**اصلاح:** هر entry کامپوننت و `__ArgProps`ش رو **داخل همون `dynamic(() => import(...))`** لود می‌کنه. فیلتر propها رفت داخل chunk تنبل (`withAllowedProps.tsx`)، و `Fragment` حالا `fragmentInput={{ props, variants }}` پاس می‌ده. خروجی دقیقاً همونه: `pick(props, allowed)` و بعد `...variants`، به‌همراه `data-fragment-*`.
- ⚠️ `import()` باید **مستقیم داخل آرگومان `dynamic()`** بمونه، نه پشت یه تابع کمکی. SWC از روی همین `import()`ها `loadableGenerated` رو می‌سازه تا chunk برای SSR و hydration preload بشه.
- بازنویسی مکانیکی بود (۳۸ entry)، و با یه اسکریپت مقایسه، entry به entry چک شد: همون ماژول کامپوننت، همون لیست ArgProps، همون extraها (`overrides` برای SearchResults)، همون `id` و `projectId`. **۰ اختلاف.**

**تله‌ی اندازه‌گیری:** سرورهای لوکال روی پوشه‌ی مشترک با سشن‌های دیگه تداخل دارن (`.next` زیر پای سرور همدیگه عوض می‌شه). آزمایش build رو همیشه توی یه git worktree جدا انجام بده، روی پورت آزاد. برای اینکه APIها از پورتی غیر از ۳۴۴۳ جواب بدن، Chrome رو با `--disable-web-security` بالا بیار (فقط برای تست).

## ۳.۱۱ پروفایل تدریجی: بدون اسپینر، هر بخش به‌محض آماده شدن (2026-09-28)

**مشکل:** روی ناوبری کلاینت به `/dr/[slug]` (پوسته‌ی CSR، `shouldFetchOnClient`) کل پروفایل با یه fetch تجمیعی (`getAggregatedProfileData`) گرفته می‌شد و تا آخرین API جواب نمی‌داد، کاربر فقط اسپینر می‌دید.

**مکانیزم:**
- **تکه‌ها:** همون aggregator به fetcherهای جدا شکسته شد (`src/modules/profile/functions/profilePieces.ts`) و یه `assembleProfile` خالص همون props قبلی رو از تکه‌ها می‌سازه. `useProgressiveProfile` هر تکه رو یه query جدا می‌کنه.
- **دو ردیف:** ردیف A بدون وابستگی و همه با هم (اعتبارسنجی slug، نام، تخصص، عکس، بیوگرافی، مطب‌ها، گالری، امتیاز، زمان انتظار، بازدید). ردیف B منتظر وابستگیش می‌مونه (نظرها بعد از امتیاز، کد نظام و risman بعد از slug، ویزیت آنلاین بعد از مطب‌ها، ویجت‌ها و بیمه و امکانات بعد از user id).
- **`validatedSlug`:** تکه‌ها اول خوش‌بینانه روی slug آدرس می‌رن. اگه اعتبارسنجی slug دیگه‌ای (canonical) بده، همه دوباره زیر اون slug گرفته می‌شن (`keepPreviousData`) و نظرها فقط زیر slug نهایی.
- **seed از کش سرچ:** اگه کاربر از کارت سرچ اومده، نام و عکس و تخصص از کش react-query سرچ خونده می‌شه و هدر در همون فریم اول نشون داده می‌شه (`profileSeedFromSearch.ts`).
- **رونمایی به ترتیب:** هر بخش وقتی آماده‌ست (`sectionReady`) که تکه‌هاش settle شده باشن، ولی فقط وقتی نشون داده می‌شه که همه‌ی بخش‌های بالاترش هم نشون داده شده باشن (`revealInOrder`). پس هیچ بخشی زیر دست کاربر جابه‌جا نمی‌شه. تا اون موقع یه skeleton هم‌اندازه با `aria-busy` جاش هست.
- کارت نوبت‌دهی و risman تا جواب Saman (وضعیت نوبت‌دهی) منتظر می‌مونن، وگرنه ۲۴۵px رشد می‌کنن. این انتظار **حداکثر ۲.۵ ثانیه** از لحظه‌ی آماده شدن داده‌ی خود بخش شمرده می‌شه (`SAMAN_REVEAL_TIMEOUT_MS`).

**بدون فلگ (تصمیم owner):** مسیر تدریجی مستقیماً جای fetch قدیمی رو گرفت و فلگ GrowthBook نداره. برگشت یعنی revert کامیت‌ها.

**عددها** (2026-09-28، موبایل ۴۱۲×۹۱۵، CPU ×4، ۵ اجرای یکی در میون، build پایه `ae202f4d` در برابر build جدید، زمان از tap روی کارت سرچ):

| میانه (ms) | پایه (اسپینر) | تدریجی |
|---|---|---|
| نام پزشک در هدر | ۲۲۷۸ | **۱۴۹۳** |
| کارت نوبت‌دهی | ۳۱۶۱ | ۳۰۷۶ |
| کامل شدن صفحه | ۳۱۶۱ | ۳۰۷۶ |

سود اصلی **اولین محتوای واقعی**ه (حدود ۰.۸ ثانیه زودتر، و به‌جای اسپینر، skeleton هم‌شکل صفحه). زمان کامل شدن تقریباً همونه، چون کارت نوبت‌دهی منتظر Saman می‌مونه. یه اجرا ۴.۴ ثانیه طول کشید (سقف ۲.۵ ثانیه‌ی Saman).

**برابری آمار:** `scripts/perf/event-parity.js` روی پایه و جدید (هر دو با `--disable-web-security`، چون پورت غیر ۴۴۳ بود)، سه بار: همه‌ی ردیف‌ها برابر، به‌جز `doctor profile page view` روی بعضی پزشک‌ها. پایه اونجا **یه نسخه‌ی تکراری byte-به-byte یکسان** می‌فرسته (۲ به‌جای ۱، به‌خاطر race). جدید همیشه دقیقاً یکی می‌فرسته، با payload یکسان.

**تله‌ها:**
1. **آمار فقط بعد از `complete`.** همه‌ی effectهای آمار و داده‌ی پروفایل (page view، `profile_render_result`، بازدید، store بازخوردها) پشت `progressivePending` هستن تا همون تعداد و payload یه رندر کامل رو داشته باشن.
2. **page view صفر بار فرستاده می‌شد.** `GrowthbookGlobalContext` (Plasmic) موقع mount هر بخش Plasmic، `slug` در GrowthBook رو با provider slug خودِ **بیننده** (برای مهمان `undefined`) بازنویسی می‌کنه. در مسیر قدیم بخش‌ها زیر اسپینر و قبل از set شدن slug mount می‌شدن. در مسیر تدریجی بعدش mount می‌شن، پس شرط `getAttributes().slug === slug` هیچ‌وقت درست نمی‌شد. اصلاح: یه effect غیر-layout در خود صفحه (که بعد از effectهای فرزندها اجرا می‌شه) slug رو برمی‌گردونه. dependency هم `information.id` شد، نه خود object، چون assemble روی هر تغییر وضعیت query یه object تازه می‌سازه (۲ تا ۳ page view).
3. **skeleton باید remount بشه، نه جابه‌جا.** هر skeleton جای خودش هست و با آماده شدن بخش، unmount می‌شه. اگه یه skeleton رو بین بخش‌ها جابه‌جا کنی، React state بخش‌ها رو قاطی می‌کنه.
4. **ارتفاع skeletonها اندازه‌گیری شده‌ست** (`SECTION_SKELETON_HEIGHT` در `ProfileSectionSkeleton.tsx`). هر وقت طراحی یه بخش عوض شد، دوباره اندازه بگیر، وگرنه موقع رونمایی CLS برمی‌گرده. تست محافظ در `sectionReadiness.spec.ts` هست.
5. **rule CSS فقط زیر `[data-progressive]`.** wrapper خالی fetcher امتیاز ویزیت آنلاین (`PlasmicServices_httpRestApiFetcher:empty`) یه gap اضافه می‌گرفت و دکمه رو ۱۲px پایین می‌برد. پروفایل‌های SSR نباید تغییر کنن.
6. **CLS باقی‌مونده در cold start:** وقتی chunkهای aside هنوز لود نشدن یا کش خالیه، یه جابه‌جایی کوچیک ممکنه بمونه. روی ناوبری گرم صفره (e2e).

---

## ۳.۱۱ CSS مشترک همه‌ی صفحه‌ها (`_app`): ۳۷۸ ← ۱۷۲KB (2026-09-28)

CSS `_app` روی **همه‌ی** صفحه‌ها render-blocking ه. دو مقصر داشت:

**۱. فایل‌های سراسری `plasmic.css` هر پروژه (حدود ۱۶۰KB).** محتوای `plasmic.css` هر پروژه **دقیقاً همون** `plasmic.module.css`ه، و کامپوننت‌های generate‌شده فقط از نسخه‌ی module استفاده می‌کنن. تنها کلاس‌های بدون hash که به‌صورت رشته استفاده می‌شن `plasmic_default__inline` و `plasmic_default__component_wrapper`ن. استثنا `hamdast_khedmat`ه (codegen قدیمی‌تر: `root_reset_<id>` و `plasmic_tokens_<id>` سراسری، و tokenهای design system رو از طریق `@import`های خودش می‌گیره).
- **اصلاح:** importهای ۱۶ پروژه از `_app` پاک شدن و ۲۲ فایل `plasmic.css` که دیگه کسی import نمی‌کرد حذف شدن. `_app` به‌جاشون `src/styles/plasmic-project-globals.css` (همون دو کلاس) رو import می‌کنه. خدمت و `@import`های زنجیره‌ش دست‌نخورده موندن.
- اول با `NormalModuleReplacementPlugin` در webpack حلش کرده بودیم، چون CLI پلاسمیک موقع sync importها رو برمی‌گردوند. ولی **Plasmic دیگه استفاده نمی‌شه** (آخرین sync: 2026-06-17؛ workflow و `plasmic-sync` و `plasmic.json` هم حذف شدن)، پس اصلاح مستقیم جایگزینش شد. ⚠️ **کار دور زدن sync نکن؛ خروجی Plasmic کد خودمونه.**

**۲. زنجیره‌ی لانچر هم‌دست (حدود ۵۰KB CSS، به‌علاوه‌ی JS).** سه مسیر استاتیک بود، هر سه برای چیزی که فقط کاربر واردشده یا پزشک می‌بینه:
- `LauncherBlockNotifications` در `appBar`، `header` و `mobileNavbar`، و `LauncherDesktopApps` (فقط پزشک) در `header` ← `dynamic()` با SSR.
- `appFrame` دو تابع URL رو از **فایل صفحه‌ی** `src/pages/_/[app_key]/[...params].tsx` import می‌کرد، و اون صفحه `LauncherProfile` رو استاتیک وارد می‌کنه. توابع رفتن به `src/modules/hamdast/utils/appUrl.ts`. ⚠️ **از فایل صفحه import نکن**؛ کل گراف اون صفحه همراهش میاد.

**نتیجه:** `_app` از **۳۷۸KB به ۱۷۲KB** رسید. باقیش حدود ۱۳۳KB `globals.css` (Tailwind) و زنجیره‌ی خدمت (حدود ۳۵KB)ه.

**بررسی:** build سبز. ظاهر خانه، سرچ، و `/_/apps` روی موبایل با پروداکشن یکی بود (تفاوت فقط داده‌ی API که روی localhost به‌خاطر CORS نمیاد). خطای hydration نبود. `real-flows` روی `localhost:3445`: ۶ تست پاس و ۵ تست skip (پروفایل و رزرو به‌خاطر CORS؛ keep-alive هنوز در `main` نیست). **تست نشده:** نوار لانچر پزشک و اعلان‌ها بعد از ورود. قبل از merge با اکانت پزشک چک بشه.

## ۳.۱۲ فایل پایه‌ی تکراری پروژه‌های Plasmic یکی شد (2026-09-28)

**مشکل:** `plasmic.module.css` هر پروژه ۴۸ تا ۷۲ rule reset داره که بین پروژه‌ها **متنش یکیه**، ولی چون CSS module ه هر نسخه hash خودش رو می‌گیره. صفحه‌ای که ۸ پروژه استفاده می‌کنه (سرچ) همون resetها رو ۸ بار parse می‌کنه. فقط سه rule فرق دارن: `.plasmic_tokens`، `.plasmic_default_styles` و `.plasmic_mixins`، که فقط custom property دارن.

**اصلاح (مستقیم در کد):** پروژه‌هایی که resetشون **دقیقاً** یکیه یه فایل مشترک گرفتن، مثلاً `fragment_design_system` برای fragment/booking/search/ravi_r_r، و `launcher` برای launcher/paziresh_24_design_system. هدر هر فایل اعضاش رو نوشته. token و mixinهاشون کنار هم ادغام شدن، چون شناسه‌ها یکتان و برخورد مقدار چک شد. متغیرهای alias `--plasmic-token-*`/`--plasmic-mixin-*` که هیچ‌جا استفاده نمی‌شدن حذف شدن. ۱۲ فایل حذف شد و importها به فایل مشترک اشاره می‌کنن. `hamdast_khedmat` (با `@import`) دست نخورده.

| صفحه | CSS قبل | بعد | ruleها |
|---|---|---|---|
| `/s/…` | ۵۳۰KB | ۴۵۴KB | ۴۰۹۱ ← ۳۸۸۴ |
| `/dr/…` | ۵۷۸KB | ۴۹۰KB | ۳۹۶۷ ← ۳۶۹۸ |
| `/` | ۴۴۸KB | ۳۹۷KB | ۳۶۷۷ ← ۳۵۳۸ |

**بررسی:** `scripts/perf/style-snapshot.mjs` و `style-diff.mjs`. این دو اسکریپت `getComputedStyle` همه‌ی عناصر ۶ صفحه رو روی موبایل می‌گیرن و دو build رو **هم‌زمان** مقایسه می‌کنن؛ تفاوت‌هایی که بین دو اجرای خود build پایه هم هست نویز حساب می‌شن. برای هر دو قدم ۳.۱۱ و ۳.۱۲: **۰ تفاوت در ۳۳۴۲ عنصر.** ⚠️ build پایه رو هم‌زمان روی پورت دیگه بالا بیار. snapshot قدیمی به‌خاطر تغییر داده‌ی زنده تفاوت الکی نشون می‌ده.

## ۳.۱۳ Tailwind چاق نیست (بررسی، 2026-09-28)

Tailwind حدود ۱۳۴KB و ۲۰۹۴ rule داره، سراسری روی همه‌ی صفحه‌ها. توزیعش طبیعیه (bg، border، text، shadow و…)، و safelist یا پلاگینی که حجم بسازه نداره. با `content` محدود به فایل‌هایی که واقعاً در bundle کلاینت هستن (از source mapها)، فقط **۸۷ rule** کم شد (حدود ۴٪، از ۱۷۶ فایل `src` که به مرورگر نمی‌رسن). پس کوچیک‌کردنش یعنی حذف کد مرده، نه تنظیمات. ارزشش برای پرفورمنس کمه.

---

## ۳.۱۴ سرچ ← سرچ: commit اول دیگه لیست قبلی رو رندر نمی‌کنه (2026-09-29)

**معیار درست:** `routeChangeComplete` نشونه‌ی «محتوای جدید دیده شد» نیست. روی موبایل ×۴ آدرس در ~۰.۳ ثانیه عوض می‌شه ولی DOM تا حدود ۲ تا ۳ ثانیه همون قدیمیه، بعد اسکلت میاد و بعد کارت‌ها. برای مقایسه‌ی نسخه‌ها زمان اسکلت و اولین کارت رو از خود DOM بخون (`scripts/perf/search-to-search-visible.js`)، نه `complete`.

**پیدا کردن علت:** با تفکیک runtime (کلیدهایی که فقط موقت توی build آزمایشی بودن) و شمارش رندر/commit، روی همین انتقال دیده شد: ۵ رندر صفحه، ۴ commit، و حدود ۲۲۰ رندر wrapper کارت برای ۲۰ کارت (حدود ۱۰ بار برای هر کارت). commit اول موقع تغییر مسیر **لیست قبلی رو با آدرس جدید** رندر می‌کرد (حدود نصف کار رندر صفحه)، چون `useSearch` حالت «در حال بارگذاری + خالی» رو فقط توی یه effect می‌گذاشت.

**اصلاح** (`src/modules/search/hooks/useSearch.ts`): وقتی `asPath` عوض شد، همون موقع رندر state رو تنظیم می‌کنیم (الگوی «adjust state while rendering» خود React). commit اول از همون اول «در حال بارگذاری + خالی» رو نشون می‌ده. effect قبلی می‌مونه (identity لیست خالی رو نگه می‌داره تا رندر اضافه نسازه).
- **تست:** `useSearch.spec.tsx`. روی کد قدیمی قرمزه و روی جدید سبز (فقط رندرهای commit‌شده شمرده می‌شن).
- **آمار:** `scripts/perf/event-parity-search.js` (بارگذاری، سرچ ← دسته، فیلتر shallow، صفحه‌ی ۲، پروفایل و Back) روی کد قدیمی و جدید، دو بار هرکدوم: **۰ تفاوت** با `parity-compare.js` (`search_view` یکی و `search_card_view` به‌ترتیب ۲۰/۲۰/۴۰ در هر فاز، مثل قبل).
- **اثر** (موبایل ×۴، `/s/tehran/` ← `/s/tehran/cardiovascular/`، یکی در میون): رندر wrapper کارت‌ها **حدود ۲۲۰ ← ۱۱۵**؛ زمان اسکلت حدود ۲.۶ ← ۱.۸ ثانیه، ولی نوسان اندازه‌گیری روی لپ‌تاپ زیاده (زمان اسکلت بین اجراها ۱.۱ تا ۴.۲ ثانیه)، پس **فقط شمارش‌ها قابل اتکان**. عدد واقعی رو بعد از deploy از RUM بخون.
- **چیزی که رد شد:** نادیده گرفتن `setAttributes` یکسان GrowthBook (۷ از ۸ فراخوانی بی‌اثر بودن) تعداد رندر رو عوض نکرد. مصنوع محیط: روی `localhost:<port>` بدون `--disable-web-security` API `baseInfo` به‌خاطر CORS خطا می‌ده و retry اضافه رندر می‌سازه؛ اندازه‌گیری رو با `NOSEC=1` یا روی `local.paziresh24.com` بگیر.

---

## ۳.۱۵ باکس جستجو فقط وقتی متن یا شهر عوض شد از نو ساخته می‌شه (2026-09-29)

**مشکل:** `<Suggestion key={asPath}>` باعث می‌شد باکس جستجوی پلاسمیک با هر تغییر مسیر (فیلتر، دسته، صفحه) کامل از نو ساخته بشه. با تفکیک runtime (حذف باکس از رندر) سهمش حدود ۰.۸ ثانیه از زمان دیده شدن اسکلت روی موبایل ×۴ بود.

**چرا `key` بود:** باکس متنش رو فقط موقع mount از `defaultValue` می‌خونه، و state داخلی‌ش (فوکوس، دیالوگ شهر) با remount ریست می‌شد. `key` قدیمیه (از 2022، قبل از پلاسمیک).

**اصلاح:** `key={`${text}|${city.id}`}` توی `src/pages/s/[[...params]].tsx`. وقتی متن یا شهر عوض شد، مثل قبل remount می‌شه و مقدار تازه رو می‌گیره.

**بررسی (UI، قبل و بعد، همون build با کلید runtime):** این مسیرها **کاملاً یکسان** بودن: متن + Enter، انتخاب پیشنهاد (سه پیشنهاد)، انتخاب «همه شهرها» از دیالوگ شهر، متن ← بدون متن و برعکس، فیلتر shallow. لیست پیشنهاد و دیالوگ شهر بسته می‌شن، مقدار input و برچسب شهر درست می‌شن. **تنها تفاوت:** اگه مسیر عوض بشه **بدون اینکه خود باکس ازش خبردار شده باشه** و لیست پیشنهاد باز باشه (مثلاً `router.push` برنامه‌نویسی‌شده، یا ریدایرکت خودکار)، لیست باز می‌مونه. قبلاً remount می‌بستش. برای کاربر واقعی این مسیر عملاً پیش نمیاد (لیست تمام‌صفحه‌ست). یه راه حل با state استور (`isOpenSuggestion`) امتحان شد و جواب نداد، چون فوکوس پلاسمیک همیشه توی استور ثبت نمی‌شه.
- **آمار:** `event-parity-search.js` روی کلید قدیمی و جدید، دو بار هرکدوم: **۰ تفاوت** (اثرهای mount پلاسمیک رویداد نمی‌فرستن).
- **تست ماندگار:** `e2e/specs/search-box-remount.spec.ts` (۶ تست). روی کلید قدیمی ۵ تای اول سبز و تست «remount نشه» قرمز؛ روی جدید هر ۶ سبز.
- **اثر** (موبایل ×۴، ۵ اجرای یکی در میون، `NOSEC=1`): زمان اسکلت حدود ۰.۸۷ ← ۰.۵۷ ثانیه، TBT حدود ۳.۳ ← ۲.۶ ثانیه، بلندترین task حدود ۰.۸۳ ← ۰.۵۸ ثانیه. اولین کارت تغییری نکرد. عدد واقعی رو بعد از deploy از RUM بخون.

## ۳.۱۶ کارت نوبت‌دهی پروفایل: درخواست‌ها از لحظه‌ی tap، و رونمایی نهایی (2026-09-29)

**سؤال:** بعد از tap روی کارت سرچ، کارت نوبت‌دهی پروفایل منتظر چیه؟ (`scripts/perf/search-to-profile-booking.js`: موبایل، CPU ×4، latency ۱۵۰ms، زمان از tap تا رونمایی کارت؛ `DIAG=1` آبشار درخواست‌ها، `PROFILE=` پروفایل CPU.)

**تشخیص:**
- روی ×4 صفحه‌ی پروفایل **حدود ۲ ثانیه بعد از tap** commit می‌شه (رندر route داخل transition ری‌اکته؛ کامنت `ProfileNavigationPreview`). هدری که زودتر دیده می‌شه مال خود preview روی صفحه‌ی سرچه.
- همه‌ی queryهای پروفایل **بعد از commit** شروع می‌شن. پس درخواست‌های کارت (مطب‌ها، خدمات ویزیت آنلاین، سامان) تازه حدود ۲ تا ۳ ثانیه بعد از tap می‌رن، در حالی که شبکه در این فاصله بیکاره.
- سامان به‌تنهایی گلوگاه نیست: در build پایه جواب سامان حدود ۱ ثانیه **قبل** از رونمایی کارت می‌رسه.

**ایده‌ی ردشده: prefetch سامان با مکث روی کارت سرچ (۱ ثانیه).** پیاده و اندازه‌گیری شد (۶ جفت آرام یکی در میون، یه پزشک): میانه‌ی رونمایی کارت پایه **۳.۱ ثانیه** و جدید **۳.۳ ثانیه**، یعنی بدون سود. فقط بار روی سامان اضافه می‌کرد، پس حذف شد. (بعداً به تصمیم owner به شکل کامل‌تر برگشت: ۳.۱۸.)

**اصلاح ۱: شروع درخواست‌های کارت در لحظه‌ی tap.** `prefetchBookingPieces` (در `useProgressiveProfile.ts`) روی `routeChangeStart` یه tap (همون جایی که `ProfileNavigationPreview` preview رو می‌سازه) مطب‌ها، خدمات ویزیت آنلاین (فقط اگه کارت سرچ ویزیت آنلاین داره) و سامان رو با **همون query keyها و fetcherهای پروفایل** می‌گیره. هیچ درخواست اضافه‌ای نیست؛ فقط زودتر شروع می‌شن.
- ⚠️ **fetcherهای هدر (نام، تخصص، عکس، بیوگرافی) عمداً prefetch نمی‌شن:** این‌ها رویداد Splunk (`doctor_*_api_success`) می‌فرستن و زمانشون نباید عوض بشه.
- `ProfileNavigationPreview` حالا «قبلاً دیده شده» رو از تکه‌ی `name` تشخیص می‌ده، نه `centers`: یه tap رهاشده که فقط مطب‌ها رو prefetch کرده نباید preview رو خاموش کنه.
- **نتیجه:** شروع درخواست سامان بعد از tap از **۱.۹ تا ۴.۷ ثانیه** به **۰.۱ تا ۰.۴ ثانیه** رسید. کارت نوبت‌دهی دیگه منتظر درخواستی بعد از commit نیست. در ۸ جفت، ۶ بار جدید سریع‌تر بود (اختلاف میانه حدود ۰.۶ ثانیه)، ولی نویز ماشین (سرورها و سشن‌های دیگه) از خود اثر بزرگ‌تر بود. **عدد قطعی رو بعد از deploy از RUM بخون** (`/dr/[slug]`، p75 سرچ ← پروفایل).

**اصلاح ۲: رونمایی نهایی (باگ قدیمی که با اصلاح ۱ بیشتر دیده می‌شد).** برای پزشک‌های دارای ویزیت آنلاین، کارت نوبت‌دهی نشون داده می‌شد، بعد حدود ۳۰۰ms به skeleton برمی‌گشت و دوباره ظاهر می‌شد. علتش این بود که query چت-lifecycle (شرط رونمایی کارت) اول با slug بود و وقتی `user_id` پزشک می‌رسید key عوض می‌شد و دوباره pending می‌شد. این باگ در build پایه هم بود. پیامدهاش: پرش جلوی چشم کاربر، و remount شدن `Services` که یه `online_visit_visibility:gate_evaluated` تکراری می‌فرستاد. حالا `revealSectionStates` یه set برای هر پزشک می‌گیره: **بخشی که یه بار نشون داده شد دیگه به skeleton برنمی‌گرده** (key: `id#n`، چون تعداد بلوک‌های ویجت ممکنه عوض بشه).
- `Services` در حالت تدریجی قبل از فرستادن `gate_evaluated` منتظر `doctor_id` می‌مونه (prop `progressivePending`). وگرنه کارتی که زودتر رونمایی شده، رویداد رو با `doctor_id: null` می‌فرستاد، در حالی که پایه همیشه id داشت.

**برابری آمار** (`event-parity.js` با `--disable-web-security`، سه بار): دو بار **۰ تفاوت**. یه بار پایه `gate_evaluated` رو دو بار فرستاد (همون باگ پرش) و جدید دقیقاً یه بار. payload هم یکسان بود (`doctor_id` در همه).

**تله‌های اندازه‌گیری:**
1. ترتیب نتایج سرچ در طول روز عوض می‌شه، پس `CARD=n` بعد از چند ساعت یه پزشک دیگه‌ست. پروفایل بعضی پزشک‌ها روی ×4 long task چندثانیه‌ای داره. هر مقایسه رو هم‌زمان و یکی در میون انجام بده. `DOCTOR=<بخشی از slug>` برای ثابت نگه داشتن پزشک هست، ولی متغیر محیطی فارسی در ویندوز خراب می‌رسه؛ از بخش لاتین/عددی slug استفاده کن.
2. `mc.yandex.ru` گاهی حدود ۲۰ ثانیه hang می‌کنه (`NO_YANDEX=1`).
3. `absent-score` نشونه‌ی خوبی برای شمردن mountهای `Services` نیست، چون fetcher پلاسمیک کشش می‌کنه. remount رو با MutationObserver روی `[data-section-id="booking"]` پیدا کن.

---

## ۳.۱۷ درخشش skeletonها روی compositor، نه main thread (2026-09-30)

**تشخیص** (trace کروم، سرچ ← پروفایل، موبایل CPU ×4): بین tap و اولین commit پروفایل، بخش بزرگی از کار main thread «Paint» بود. انیمیشن `.skeleton-shimmer` (در `globals.css`) خود `background-position` بلوک رو حرکت می‌داد و این یعنی **هر فریم، هر skeleton روی main thread دوباره نقاشی می‌شه**؛ درست وقتی صفحه‌ی بعدی داره ساخته می‌شه. preview پروفایل، skeletonهای خود پروفایل و لودینگ سرچ همه همین کلاس رو دارن.

**اصلاح:** نوار درخشش حالا یه `::after` ه که با `transform: translateX` حرکت می‌کنه، و این رو compositor بیرون از main thread اجرا می‌کنه. هندسه دقیقاً همونه: نوار نصف عرض بلوک، از ‎-150%‎ تا ‎250%‎ عرض خودش، که معادل `background-position` قبلی با `background-size: 50%` ه. RTL همون `reverse` ه و `prefers-reduced-motion` نوار رو حذف می‌کنه. بلوک `overflow: hidden` گرفته و `position: relative` فقط وقتی که خودش `absolute`/`fixed`/`sticky` نباشه. هیچ `<Skeleton>`ی فرزند یا کلاس موقعیت نداشت (۱۵۹ استفاده بررسی شد). `will-change` عمداً گذاشته نشد، چون برای هر skeleton یه لایه‌ی دائمی می‌ساخت؛ خود انیمیشن تا وقتی اجرا می‌شه لایه رو ارتقا می‌ده.

**برابری تصویری:** همه‌ی ترکیب‌های کلاسی که در کد هست (Skeleton با هر گردی، و placeholderهای کارت نوبت‌دهی) روی CSS واقعی صفحه و `dir=rtl`، با انیمیشن فریزشده در ۶ لحظه، قبل و بعد عکس گرفته شد. **بیشترین اختلاف رنگ هر پیکسل ۵ از ۲۵۵** بود (نویز rasterize گرادیان) و هیچ پیکسلی بیشتر از ۸ فرق نداشت.

**عددها** (همون build؛ CSS قدیمی در نسخه‌ی «قدیم» تزریق شد، پس فقط درخشش فرق داره؛ ۸ جفت یکی در میون):
- مجموع Paint از tap تا کارت نوبت‌دهی **در هر ۸ جفت کمتر شد**. میانه‌ی ۵ جفت آخر: **۳۲۶ ← ۱۷۶ms**؛ در اجراهای کُند ماشین: ۱۲۷۰ ← ۲۶۰ms.
- زمان دیوار تا commit و تا کارت نوبت‌دهی **تفاوت قابل‌اندازه‌گیری نداشت** (میانه‌ی کارت نوبت‌دهی ۳.۳۱ در برابر ۳.۲۲ ثانیه، داخل نویز). سود با **مدت نمایش skeleton** بزرگ می‌شه: هر ثانیه انتظار روی گوشی کُند یعنی حدود ۶۰ فریم نقاشی کمتر. پس این یه اصلاح کوچیک و بی‌خطره، نه یه پرش سرعت.

**تله‌ها:**
- `transform` روی `::after` هم با Web Animations API فریز می‌شه (`document.getAnimations()`)؛ برای مقایسه‌ی تصویری همین کار رو کن. اسکرین‌شات صفحه‌ای که skeleton نداره (پروفایل SSR) مقایسه رو بی‌معنی می‌کنه؛ اول چک کن فریم‌ها در زمان‌های مختلف واقعاً فرق دارن.
- ⚠️ روی worktreeها `node_modules` یه junction به `apps/patient` ه. پوشه‌ی worktree رو با `Remove-Item`/`rm -r` پاک نکن: از داخل junction رد می‌شه و پکیج‌های مشترک رو پاک می‌کنه (این اتفاق افتاد: ۳۱۴ پکیج). اول `cmd /c rmdir <junction>`.

---

## ۳.۱۸ کارت نوبت‌دهی: شروع درخواست‌ها با مکث روی کارت سرچ (2026-09-30)

**خواسته‌ی owner:** اگه کاربر موبایل روی کارت یه پزشک در نتایج سرچ مکث کرد، داده‌ی کارت نوبت‌دهی پروفایلش از قبل گرفته بشه. بعد از باز شدن پروفایل **درخواست دومی نره**، و اگه جواب هنوز نرسیده، کارت همون loading رو نشون بده تا **همون جواب** برسه.

**تفاوت با ایده‌ی ردشده‌ی ۳.۱۶:** اون فقط سامان رو می‌گرفت و بدون prefetch لحظه‌ی tap اندازه‌گیری شد. این همون `prefetchBookingPieces` لحظه‌ی tap رو زودتر صدا می‌زنه (مطب‌ها، خدمات ویزیت آنلاین اگه کارت سرچ ویزیت آنلاین داره، سامان).

**مکانیزم** (`src/modules/profile/functions/bookingDwellPrefetch.ts`، hook `useBookingDwellPrefetch`، روی ردیف نتایج `src/pages/s/[[...params]].tsx`):
- IntersectionObserver روی `a[href*="/dr/"]` داخل ردیف نتایج. لینکی که **۱ ثانیه** پشت سر هم دست‌کم **۶۰٪** دیده بشه یعنی مکث. کارت‌هایی که بعداً رندر می‌شن (رندر تدریجی، صفحه‌ی بعد) با MutationObserver اضافه می‌شن.
- **صفحه‌ی اول نتایج بدون مکث (تصمیم owner، 2026-09-30):** تا کاربر اسکرول نکرده، کارتی که روی صفحه‌ست بلافاصله prefetch می‌شه؛ این‌ها همون کارت‌هایی‌ان که بیشتر فوری زده می‌شن. از اولین اسکرول، قاعده‌ی مکث ۱ ثانیه.
- هر پزشک **یه بار**، حداکثر **۶ پزشک** برای هر نتیجه‌ی سرچ (با عوض شدن `asPath` از نو). فقط موبایل (`isMobile`). روی **Save-Data و 2G/slow-2G** هیچ کاری نمی‌کنه (هم موقع شروع، هم لحظه‌ی شلیک).
- keep-alive صفحه‌ی سرچ رو روی پروفایل مخفی می‌کنه، پس کارت‌های مخفی intersect نمی‌کنن و تایمرشون لغو می‌شه.

**قاعده‌ی «درخواست دوم نره» از کجا میاد:** prefetch زیر **همون query keyها و fetcherهای پروفایل** می‌ره. react-query یه query در حال اجرا رو دوباره نمی‌فرسته: `useQuery` پروفایل به همون promise وصل می‌شه و تا جوابش `loading` می‌مونه، پس کارت پشت `sectionReady('booking')` و `samanSettled` همون skeleton رو نشون می‌ده. اگه جواب رسیده و از `staleTime` (۶۰ ثانیه) جوون‌تره، پروفایل از کش می‌خونه.

**قواعد تازگی عوض نشد (تصمیم owner):** `staleTime`ها همون قبلی‌ان و **رفرش ۲ ثانیه‌ای سامان** (`DEFERRED_SAMAN_REFETCH_MS`) دست نخورده. یعنی وقتی پروفایل با جواب آماده‌ی سامان باز می‌شه، همون رفرش همیشگی ۲ ثانیه بعد می‌ره، مثل revisit. سقف ۲.۵ ثانیه‌ی انتظار کارت برای سامان (`SAMAN_REVEAL_TIMEOUT_MS`) هم همونه.

**آمار:** fetcherهای مطب‌ها، خدمات آنلاین و سامان هیچ رویدادی نمی‌فرستن (logger خطای سرور فقط روی سرور فعاله). fetcherهای هدر که رویداد Splunk دارن prefetch نمی‌شن. preview لحظه‌ی tap «قبلاً دیده شده» رو از تکه‌ی `name` می‌خونه، پس یه مکث بدون tap اون رو خاموش نمی‌کنه.

**تست‌ها:** `bookingDwellPrefetch.spec.ts` (مکث، کمتر از ۱ ثانیه یا ۶۰٪، یه بار برای هر پزشک، سقف ۶ و بودجه‌ی تازه، کارت‌های دیررس، Save-Data/2G)، `useProgressiveProfile.spec.tsx` (prefetch در راه: loading و همون درخواست)، `samanDoctorAvailabilityStatus.spec.tsx` (در راه: بدون درخواست دوم؛ آماده: بدون درخواست موقع باز شدن و رفرش ۲ ثانیه‌ای سر جاش).

**بررسی در مرورگر واقعی** (build پروداکشن، موبایل ۴۱۲px، `--disable-web-security`): در مکث، مطب‌ها، خدمات آنلاین و سامان پزشک رفتند؛ بعد از tap **هیچ درخواست تکراری برای کارت نوبت‌دهی** نرفت و تنها درخواست سامان همان رفرش ۲ ثانیه‌ای بود. با سامانِ عمداً ۴ ثانیه کند (هنوز در راه موقع tap): فقط **یک** درخواست سامان، و کارت تا رسیدن همان جواب skeleton ماند. ⚠️ یه درخواست `/centers` بعد از tap هنوز می‌ره، ولی مال **گالری**ه (`fetchDoctorGalleryFromDrprofile` مطب‌ها رو خودش دوباره می‌گیره)، نه کارت نوبت‌دهی، و قبل از این تغییر هم بود.

**چرا owner هنوز loading می‌دید: chunkهای aside.** با یه لاگ موقت وضعیت شرط‌های رونمایی کارت (دسکتاپ بدون throttle): از **اولین رندر پروفایل** همه‌ی داده‌ها آماده بودن (مطب‌ها، خدمات آنلاین، سامان، چت) و تنها شرط باز `asideChunksReady` بود. `preloadAsideChunks` تازه بعد از mount پروفایل شروع می‌شد، پس کارت ۰.۲ تا ۰.۳ ثانیه بعد از commit روی skeleton می‌موند (روی گوشی بیشتر). اصلاح: `preloadProfileAsideCode` (dynamic import، bundle سرچ بزرگ نمی‌شه) در لحظه‌ی مکث و لحظه‌ی tap همون chunkها رو می‌گیره. فقط کد، بدون API و بدون رویداد. **نتیجه:** کارت در **همون frame ای که پروفایل commit می‌شه** کامله (سه پزشک بدون throttle، یکی با CPU ×4، یکی با tap فوری بدون مکث). loadingی که هنوز دیده می‌شه preview قبل از commit ـه، یعنی هزینه‌ی رندر route (۰.۳ تا ۰.۶ ثانیه روی لپ‌تاپ، چند ثانیه روی ×4)، نه داده.

**برابری آمار** (`event-parity.js` با `--disable-web-security`، build پایه‌ی `perf/booking-prefetch-on-tap` در برابر جدید): ۴ جفت سالم **۰ تفاوت**. یه جفت دیگه در اجرای جدید همه‌ی APIهای هدر خطای شبکه دادن (`network_error`) و کنار گذاشته شد. e2e مسیرهای واقعی روی build شاخه: ۸ سبز، ۳ skip (پروفایل/نوبت روی localhost).

**عدد:** سود این تغییر زمانیه که بین مکث و tap می‌گذره (حداکثر همون فاصله). روی لپ‌تاپ اندازه‌ی قابل اعتمادی ازش نگرفتیم (۳.۱۶: نویز ماشین از خود اثر بزرگ‌تره). **بعد از deploy از RUM بخون** (`/dr/[slug]`، p75 سرچ ← پروفایل) و بار اضافه‌ی سامان/مطب‌ها رو از لاگ سرور چک کن.

---

## ۳.۱۹ کارت نوبت‌دهی بدون skeleton و بدون پرش بعد از ورود از سرچ (2026-09-30)

**خواسته‌ی owner:** بعد از زدن روی کارت سرچ در موبایل، کادر نوبت‌دهی نه skeleton نشون بده و نه بعد از ورود تکون بخوره؛ مثل هدر، از لحظه‌ی اول با داده‌ی آماده.

**۱. کارت واقعی در پیش‌نمایش** (`PreviewBooking.tsx`): پیش‌نمایش لحظه‌ی tap (`ProfileNavigationPreview`) به‌جای `BookingSkeleton`، خودِ بخش booking پروفایل رو رسم می‌کنه: همون `assembleProfile` + `Aside` با داده‌ی prefetch‌شده و seed کارت سرچ. `Services` یه prop به اسم `preview` داره که همه‌ی اثرهای جانبی رو خاموش می‌کنه: `gate_evaluated`، نوشتن `slug` در GrowthBook، درخواست‌های خودش، رفرش ۲ ثانیه‌ای سامان و دکمه‌ی چسبان پایین. skeleton فقط وقتی می‌مونه که داده هنوز در کش نیست، و به‌محض رسیدنش (اشتراک روی query cache) کارت جاش میاد. کد پیش‌نمایش با chunkهای aside در لحظه‌ی مکث/tap لود می‌شه (`preloadProfileAsideCode`)، پس bundle سرچ بزرگ نمی‌شه.

**۲. پرش‌هایی که بعد از ورود دیده می‌شد و علتشون** (با PerformanceObserver روی layout-shift و درخت المان‌های کارت در هر فریم؛ بعضی فقط در Chrome خودِ owner، عرض ۳۳۰ تا ۳۹۳px، پیدا شدن):
- **۱۲px در پیش‌نمایش:** wrapper خالی fetcher امتیاز غیبت (`PlasmicServices_httpRestApiFetcher:empty`). اصلاح CSS بخش ۳.۱۱ فقط زیر `[data-progressive]` بود؛ حالا `[data-profile-preview]` هم.
- **ردیف «مدت زمان گفتگو» (۲۹px):** تا تکه‌ی تخصص برسه، تخصص از کارت سرچه و گروهش id نداره؛ کارت پلاسمیک شاخه‌ی «بدون گروه» رو می‌گیره. `Services` حالا تا اون موقع (`preview`/`progressivePending`) یه گروه بی‌id می‌ده. فقط گروه‌های ۲۱/۴۷ بعدش یه خط متن عوض می‌کنن.
- **خط «میانگین زمان انتظار» (۲۸px):** `avg-waiting-time` حالا با تکه‌های کارت prefetch می‌شه (کلید `waiting` خود پروفایل).
- **متن دکمه‌ی ویزیت آنلاین** («… حدود ساعت …»): از `/api/bookings/first-available` میاد، نه سامان. در عرض باریک دو خطی می‌شد. حالا برای خدمات قابل رزرو 5532 با کلید و fetcher خود کارت prefetch می‌شه (`onlineVisitFirstAvailableQuery`).
- **خط «امکان برقراری تماس» و متن دکمه برای بعضی پزشک‌های عمومی:** نتیجه‌ی سرچ مرکز 5532 رو نداشت، پس خدمات آنلاین prefetch نمی‌شد. حالا از روی مطب‌های prefetch‌شده هم تصمیم گرفته می‌شه.
- **«تا N روز پس از ویزیت» (چرخه‌ی چت Hami):** فلگ `online-visit-chat-lifecycle-duration` برای بعضی پزشک‌ها روی slug خودشون روشنه. gate صفحه فقط مقدار سراسری فلگ رو می‌خوند و تا جواب Hami، متن پیش‌فرض «تا ۳ روز» دیده می‌شد. حالا `isOnForSlug` (یه GrowthBook موقت روی همون featureها، بدون tracking و بدون دست زدن به attributeهای سراسری) هم در gate و هم در پیش‌نمایش؛ ساعت‌ها با slug prefetch می‌شن و کلید user-id از همون مقدار شروع می‌کنه (`fallbackSlug` با `initialDataUpdatedAt`): درخواست دوم نمی‌ره.
- **prefetch شکست‌خورده:** خطا در کش می‌موند و پروفایل از خطا شروع می‌کرد؛ برای مطب‌ها/سامان یعنی کارت پنهان و بعد دوباره ظاهر (پرش بزرگ). حالا query شکست‌خورده حذف می‌شه مگه اینکه پروفایل از قبل بخونتش.

**۳. صفحه‌ی اول نتایج بدون مکث** (تصمیم owner، ۳.۱۸).

**نتیجه** (build پروداکشن، موبایل ۳۳۰/۳۹۳/۴۱۲px، با و بدون CPU ×4): پرش کارت بعد از ورود **۰**، و کارت از اولین فریم پیش‌نمایش تا پروفایل یکسانه (ارتفاع، جای دکمه، متن نهایی API).

**تله‌ها:**
1. ابزار layout-shift عوض شدن پیش‌نمایش با پروفایل رو نمی‌بینه (لایه‌ی جدا که حذف می‌شه). مقایسه‌ی کارت پیش‌نمایش و پروفایل رو فریم‌به‌فریم انجام بده.
2. مشکل‌ها وابسته به پزشک‌ان (فلگ روی slug، نتیجه‌ی سرچ بدون 5532). فقط پزشک‌های قلب تست نکن؛ پزشک عمومی و دستگاه/عرض owner رو هم بگیر.
3. تب پس‌زمینه در Chrome هیچ فریمی رسم نمی‌کنه؛ اندازه‌گیری در تب owner فقط وقتی جلوست.

## ۳.۲۰ محو شدن نرم در جابه‌جایی صفحه‌ها (موبایل) (2026-09-30)

**خواسته‌ی owner:** جابه‌جایی بین صفحه‌ها در موبایل با یه fade نرم (حدود ۱۵۰ms). اول فقط سرچ ↔ پروفایل، بعد همه‌ی صفحه‌ها.

**مکانیزم** (`src/common/services/navigation/routeFade.ts`، از `NavigationPerf`):
- **سرچ ← پروفایل با پیش‌نمایش:** خود پیش‌نمایش (`[data-profile-preview]`) با CSS از opacity صفر روی صفحه‌ی سرچ ظاهر می‌شه: crossfade واقعی، چون سرچ زیرش دیده می‌شه. بعد پروفایل واقعی جاش میاد که همون فریمه (۳.۱۹). View Transition نمی‌گیره.
- **بقیه‌ی جابه‌جایی‌ها به یه صفحه‌ی دیگه** (Back به سرچ keep-alive، پروفایل تکراری، خانه، …): View Transition. **در `beforeHistoryChange` شروع می‌شه، نه `routeChangeStart`:** اون موقع داده‌ی صفحه‌ی جدید رسیده و React هنوز رندرش نکرده (اندازه‌گیری: موقع گرفتن تصویر قدیمی، DOM صفحه‌ی جدید هنوز نبود). پس صفحه‌ی قبلی هیچ‌وقت موقع لود داده منجمد نمی‌مونه؛ فقط زمان رندر صفحه‌ی جدید (اندازه‌گیری: ۷۰ تا ۴۰۰ms) و حداکثر `ROUTE_FADE_MAX_WAIT_MS` = ۵۰۰ms.
- صفحه‌ی روی نمایش از `routeChangeComplete` خونده می‌شه، نه `location`: روی Back آدرس موقع `routeChangeStart` از قبل مقصده.
- **نه:** دسکتاپ (`min-width: 1024px`)، `prefers-reduced-motion`، shallow، تغییر فقط query/hash در همون صفحه (فیلتر، مرتب‌سازی)، **Back در iOS** (سافاری خودش swipe-back رو انیمیت می‌کنه؛ `popstate` با capture قبل از listener خود Next گرفته می‌شه). مرورگر بدون View Transitions: بدون انیمیشن، مثل قبل.
- فقط opacity: بدون رویداد، بدون layout shift. **CLS با و بدون fade یکسانه** (۳ جفت، خانه ← سرچ حدود ۰.۷۷ تا ۰.۸۵ در هر دو). اون CLS از قبل روی اولین ورود به سرچ بوده و مال fade نیست؛ علت و اصلاحش در ۳.۲۱.


## ۳.۲۲ جهت در جابه‌جایی صفحه‌ها: push/pop به سبک iOS (2026-10-01)

**مشکل (owner):** fade بی‌جهت ۱۵۰ms معلوم نمی‌کرد جلو رفتی یا برگشتی. owner از بین Material shared-axis، iOS push/pop و fade بهتر، **iOS push/pop** رو انتخاب کرد.

- `routeFade.ts` قبل از `startViewTransition` روی `<html data-route-dir>` یکی از `forward|back|tab` می‌ذاره (`routeDirection`) و بعد از `finished` پاکش می‌کنه.
- **tab:** مبدأ و مقصد هر دو ریشه‌ی تب نوار پایین (`isTabRoot`: خانه، `/s` یا `/s/<city>`، چت، نوبت‌ها، پروفایل کاربر) ← همون crossfade، ۲۰۰ms.
- **forward** (RTL): صفحه‌ی جدید از چپ کامل وارد می‌شه، قبلی ۳۰٪ به راست با کمی تیرگی؛ ۳۰۰ms، `cubic-bezier(0.2,0.8,0.2,1)`. پیش‌نمایش سرچ ← پروفایل هم همین اسلاید رو می‌گیره.
- **back:** برعکس؛ صفحه‌ی قدیمی روی بقیه (z-index) به چپ می‌ره. جهت Back/Forward مرورگر از اندیس هر entry تاریخچه (`history.state.key` → `sessionStorage` ‏`p24_route_idx`) می‌آد، پس دکمه‌ی Forward هم «جلو» انیمیت می‌شه.
- بقیه‌ی قواعد ۳.۲۰ (موبایل، reduced-motion، بدون انتظار اضافه، Back در iOS بدون VT) دست نخورده. فقط transform/opacity روی pseudo-elementها: بدون layout shift و بدون اسکرول افقی (scrollWidth = عرض صفحه).
- ⚠️ تست در pane مخفی: VT با `InvalidStateError` abort می‌شه؛ تب باید جلو باشه. بعد از HMR روی این فایل صفحه رو reload کن، وگرنه listener قدیمی جهت رو برعکس می‌کنه.


## ۳.۲۱ صفحه‌ی اصلی ← نتایج سرچ: اولین رندر در جای نهایی، CLS ‏۰.۷۷ ← ۰ (2026-09-30)

**مشکل:** ناوبری کلاینت از `/` به `/s/tehran/cardiovascular/` روی موبایل (۳۹۳×۸۵۲) توی ۳.۵ ثانیه‌ی اول CLS حدود **۰.۷۷ تا ۰.۸۵** داشت (خیلی بد؛ مرز «خوب» ۰.۱ه). روی main هم بود، با و بدون fade جابه‌جایی صفحه.

**روش پیدا کردن:** `scripts/perf/home-to-search-cls.js`: هر entry ‏`layout-shift` با `sources` (مسیر المان، rect قبل و بعد) و با `TRACK=<selector>,…` جای و اندازه‌ی بخش‌ها در هر فریم. ⚠️ rect منبع‌ها به viewport بریده می‌شه: `0+0` یعنی «بیرون از صفحه»، نه «المان نبود».

**سه علت** (هر سه یه الگو: چیزی که بعداً شکل نهایی‌ش رو می‌گیره، اول با شکل یا اندازه‌ی دیگه رسم شده):

1. **ستون نتایج یه فریم خالی می‌شد (۰.۳۵ + ۰.۳۶).** بعد از رسیدن داده skeleton برداشته می‌شد، ولی لیست (`Fragment` ‏`SearchResults`) هنوز هیچی رسم نکرده بود؛ ستون به ۱۶۴px می‌رسید، باکس سئو و فوتر می‌اومدن توی صفحه و ۲۰۰ms بعد با اومدن کارت‌ها دوباره بیرون می‌رفتن. **علت واقعی دانلود نبود:** کد لیست رو صفحه‌ی اصلی از قبل لود کرده بود. `next/dynamic` در اولین mount هر نمونه همیشه `null` رسم می‌کنه، حتی وقتی ماژول توی حافظه‌ست: loaderش توی microtask حل می‌شه و `useSyncExternalStore` تغییرش رو تازه توی passive effect بعد از commit می‌بینه، یعنی **بعد از paint**. رندر ۲۰ کارت پلاسمیک هم همون ۲۰۰ms بود.
2. **باکس جستجو یه فریم دیر (۰.۰۶، گاهی).** همون مکانیزم برای `PlasmicSearchLazy` در `Suggestion`: کل صفحه ۵۸px پایین می‌رفت. بسته به زمان‌بندی، توی حدود یک‌سوم اجراهای main دیده شد.
3. **بنر «همین الان با پزشک متخصص … گفتگو کنید» ۷۵px بزرگ می‌شد (۰.۰۶).** تا جواب سرچ، دسته معلوم نیست و بنر شکل کوچیک «بدون دسته» رو می‌گرفت (و قبلش skeleton ‏۴rem خود `dynamic`)؛ با رسیدن داده شکل بزرگ ۱۵۲px می‌شد و skeleton رو هل می‌داد پایین. شکل نهایی از روی آدرس قابل پیش‌بینی نیست (مثلاً `/s/tehran/doctor/` کوچیکه، و متن در ۳۳۰px سه‌خطی).

**اصلاح:**
- **`preloadable()`** (`src/common/fragment/preloadable.tsx`): یه `dynamic()` که بعد از `preload()` نمونه‌های تازه رو مستقیم (همون commit) رسم می‌کنه. `dynamic(() => import(…))` برای SSR/hydration سر جاش می‌مونه (Next فقط importهای داخل خود `dynamic()` رو برای hydration پیش‌بارگذاری می‌کنه)، و هر نمونه انتخاب لحظه‌ی mountش رو نگه می‌داره، پس لیستِ mountشده هیچ‌وقت زیر دست کاربر remount نمی‌شه. روی `SearchResults` (رجیستری Fragment) و باکس جستجو (`preloadSearchBox`).
- **صفحه‌ی سرچ همین که کدش اجرا شد** (روی ناوبری کلاینت: قبل از اولین رندر) این‌ها رو preload می‌کنه (`[[...params]].tsx`، سطح ماژول، فقط کلاینت). همون chunkهایی‌ان که صفحه در هر حال رسم می‌کنه. هدر هم `Suggestion` رو import می‌کنه، برای همین preload داخل خود فایل نیست.
- **`Result` تا آماده شدن کد، skeleton رو نگه می‌داره** (`resultsCode.ts`: لیست + بنر). فقط mountی که skeleton نشون داده منتظر می‌مونه؛ رندر SSR/hydration هیچ‌وقت. شکل skeleton (کارت/خط) هم موقع نگه‌داشتن عوض نمی‌شه.
- **بنر به `Result` منتقل شد** (همون جای DOM) با prop ‏`hold`: تا skeleton هست، بنر همونی رو نشون می‌ده که قبلاً نشون داده بود (بعد از ناوبری از صفحه‌ی دیگه: هیچی)، و شکل جدید رو **در همون commitی** می‌گیره که skeleton با لیست عوض می‌شه. روی فیلتر shallow همون بنر قبلی سر جاش می‌مونه. `isConsult` زنده می‌مونه (تپ روی خود بنر مثل قبل فوراً پنهانش می‌کنه). بنر نسخه‌ی پلاسمیک (`search_plasmic_consult_banner`) دست نخورده.

**نتیجه** (build پروداکشن، main روی ۳۴۴۴ و branch روی ۳۴۴۳، یکی در میون، `--disable-web-security`):

| | main | branch |
|---|---|---|
| ۳۹۳px (۱۱ جفت یکی در میون) | ۰.۷۷ تا ۰.۸۵ | **۰.۰۰۰ تا ۰.۰۰۱** |
| ۳۹۳px، بعد از rebase روی main با fade ‏(`e3536161`، ۵ جفت) | ۰.۴۸ تا ۰.۸۵ | **۰.۰۰۱** |
| ۳۳۰px (۳ جفت) | ۰.۷۷ | ۰.۰۰۲ تا ۰.۰۰۸ |
| ۴۱۲px (۳ جفت) | ۰.۷۸ | ۰.۰۰۱ |
| ۳۹۳px، CPU ×4 | ۰.۰۶ و ۰.۵۰ (۲ اجرا) | ۰.۰۰۰ تا ۰.۰۰۲ در ۱۱ اجرا، یک اجرا ۰.۰۹۹ (تله‌ی ۳) |

۰.۰۰۰۷ باقی‌مونده مال داخل کارت محصوله (ردیف دکمه‌ها حدود ۲ ثانیه بعد ۱۸px جابه‌جا می‌شه)؛ روی main هم هست و جدا از این کار.

- **تست:** `result.spec.tsx` (نگه‌داشتن skeleton تا کد، hydration بدون انتظار)، `consultBanner.spec.tsx` (hold)، `preloadable.spec.tsx`. روی کد قبلی ۴ تست قرمز، روی جدید همه سبز.
- **آمار:** `scripts/perf/event-parity-home.js` جدید (خانه ← سرچ، فیلتر shallow، سرچ ← دسته‌ی دیگه، خانه ← سرچ دوم، پروفایل، Back) دو جفت، به‌علاوه‌ی `event-parity.js` و `event-parity-search.js`، main در برابر branch با `parity-compare.js`: هر سه **۰ تفاوت** (`search_view` یکی و `search_card_view` ‏۲۰ در هر فاز، مثل قبل).
- **e2e:** real-flows روی build این branch ‏۱۱ از ۱۱ سبز (با `local.paziresh24.com` که با `--host-resolver-rules` به پورت ۳۴۴۳ نگاشت شد، چون ۴۴۳ دست سرور دیگه‌ای بود؛ buildId چک شد)، و روی production ‏۱۱ از ۱۱. بعد از rebase روی main با fade، آمار (هر سه اسکریپت، ۰ تفاوت) و real-flows (۱۱ از ۱۱) دوباره گرفته شد.
- **SSR:** بنر هنوز در HTML سرور هست (LCP، DR-08 §۱۸)، خطای hydration صفر، و روی فیلتر shallow بنر حتی یک فریم هم غیب نمی‌شه.

**تله‌ها:**
1. **`dynamic()` یعنی یک فریم خالی در اولین mount، حتی با ماژول لودشده.** هر جایی که یه بخش `dynamic` در اولین رندر صفحه‌ی مقصد بالای چیز دیگه‌ای قرار داره، همین CLS رو می‌سازه. راه: `preloadable` + preload قبل از رندر.
2. **شکل وابسته به داده رو با شکل «حدسی» شروع نکن.** اگه شکل نهایی از آدرس معلوم نیست، بخش رو با چیزی که داره جاش رو می‌گیره در یه commit عوض کن (hold)، نه اینکه اول یه شکل بدی و بعد عوضش کنی.
3. **(۲۰۲۶-۱۰-۰۱) خانه‌ی اپ `/apphome` همین تله رو داشت:** Clarity برای این صفحه CLS ‏۰.۸۸ نشون داد. `apphomePatientContent` هنوز فلگ `search_plasmic_suggestion` رو مستقیم از GrowthBook می‌خوند؛ تا GrowthBook آماده بشه فلگ «خاموش» بود، `SearchBar` قدیمی رندر می‌شد و بعد با Plasmic عوض می‌شد. راه: همون `useShowPlasmicSuggestion` صفحه‌ی اصلی سایت (بدون انتظار GrowthBook) + رزرو ارتفاع ردیف «جستجوهای پرتکرار» تا داده برسه. اندازه‌گیری محلی (dev، ۳۷۵px): ‏۰.۰۱۸ ← ۰. بعد از deploy با Clarity تأیید شود.
4. **پرش نادر باقی‌مونده:** دو اجرا روی build میانی (سرور تازه روشن، ماشین زیر بار) ‏۰.۰۶ و ۰.۲۱ دادن با منبع «ردیف‌های داخل کارت skeleton از عرض ۷۷ به ۳۳۷px»، و یه اجرای CPU ×4 روی build نهایی ۰.۰۹۹ (بدون ثبت منبع). در بیش از ۳۰ اجرای دیگه دیده نشد و علتش پیدا نشد. اگه RUM بعد از deploy برای این مسیر CLS بالای ۰.۱ نشون داد، از همین‌جا شروع کن.

---

## ۳.۲۲ رویداد مشکل داخل فلوی نوبت (`UxIssue`) (2026-10-01)

**سؤال:** `route_transition` رفتن از یه صفحه به صفحه‌ی بعد رو می‌سنجه. ولی کندی‌ای که بیمار **داخل** یه گام نوبت حس می‌کنه (مثلاً ثبت نوبت ۱۵ ثانیه طول می‌کشه، یا وسط انتظار صفحه رو می‌بنده) هیچ‌جا ثبت نمی‌شد. فقط خطاهاش بود (`FactorIssue`).

- کد: `src/common/services/rum/uxIssue.ts`، که با `BookingUxIssueRum.tsx` کنار `NavigationPerf` توی `_app` سوار می‌شه. تشخیص توی لایه‌ی مشترک درخواست‌هاست (interceptor روی `clinicClient`، `apiGatewayClient`، `paziresh24AppClient`)، نه صفحه‌به‌صفحه.
- وقتی همه‌چی خوبه ساکته. فقط وقتی مشکلی توی مرورگر دیده بشه رویداد می‌فرسته:

| `event_type` | کی |
|---|---|
| `slow_api` | فراخوانی تموم شد ولی از حدش بیشتر طول کشید |
| `api_failed` | خطای شبکه، timeout، یا جواب 5xx |
| `left_while_waiting` | صفحه مخفی/بسته شد و فراخوانی هنوز منتظر بود (حداقل ۳ ثانیه). اگه همون درخواست بعداً جواب بده، رویداد بعدیش `left_reported: true` داره |
| `api_ok` | نمونه‌ی ۲٪ از فراخوانی‌های سالم، برای اینکه نرخ مخرج داشته باشه |

- مقصد: همون HEC و ایندکس `booking_events` که `FactorIssue` می‌ره، با `event_group=UxIssue`. شکل رویداد هم مثل همونه (`center_id`، `user_center_id`، `service_id`، `doctor_name`، `message`) به‌علاوه‌ی `api`، `api_url`، `duration_ms`، `limit_ms`، `http_status`، `response_status_code`، `step`، `attempt`، `request_code`، `request_id`، `connection`، `build_id`.
- `api` اسم منطقیه (`book`، `getFreeTurn`، ...)، نه URL. آدرس واقعی چندتا از این فراخوانی‌ها با GrowthBook عوض می‌شه (`booking:api-endpoints`).
- حدها و خاموش/روشن توی GrowthBook: فیچر `rum:ux-issue` با مقدار `{ enabled, limits: { book: 5000 }, min_wait_ms, ok_sample_rate }`. بدون فیچر، پیش‌فرض‌های کد استفاده می‌شه.
- حریم خصوصی: فیلدهای درخواست allowlist هستن (فقط شناسه‌ها). `api_url` تا سر endpoint بریده می‌شه (شناسه‌ی توی path نمی‌ره) و `current_url` بدون query string می‌ره، چون صفحه‌ی رسید `pincode` رو توی query داره. اسم، موبایل، کد ملی و توکن هیچ‌وقت فرستاده نمی‌شه.
- فقط داخل فلوی نوبت: تا وقتی صفحه‌ای با `setUxIssueContext` گام (`step`) نگفته باشه، هیچ درخواستی دیده نمی‌شه. برای همین `getFreeTurn` پروفایل پزشک رویداد نمی‌سازه. الان صفحه‌ی نوبت، فاکتور و رسید گام رو می‌گن.
- حد `getFreeTurn`/`getFreeDays`/`getFreeTurns` ‏۵ ثانیه‌ست، نه ۳: p95 عادی‌شون حدود ۳.۳ ثانیه‌ست و حد ۳ ثانیه روزی بیش از ده هزار رویداد می‌ساخت.
- هنوز پوشش نداره: `/api/addBookToQueue`، `PATCH /v1/book/:id` (finalize)، `callBookingAddonEndpoint`.
- مثل بقیه‌ی RUM فقط وقتی `IS_PRODUCTION` روشنه. اگه GrowthBook لود نشه، با پیش‌فرض‌های کد روشن می‌مونه (رویداد فقط موقع مشکل فرستاده می‌شه، پس ضرری نداره).

- **تست روی staging (2026-10-01، `patient-next`، build `aC5ebWMHPeOpzAXbWiKDc`):** توی مرورگر واقعی، ۴ بار لود صفحه‌ی نوبت ۴ رویداد `api_failed` توی Splunk نشوند (`getFreeTurn`، `step=SELECT_TIME`، `current_url` بدون query)، و بستن صفحه وسط یه درخواست معطل یه `left_while_waiting` با `leave_reason=pagehide` فرستاد که با `keepalive` رسید. `slow_api` روی staging قابل نشون دادن نیست: gateway نوبت‌دهی origin `patient-next.p24cloud.ir` رو توی CORS راه نمی‌ده، پس اونجا `getFreeTurn` همیشه شکست می‌خوره (و خود همین رو `api_failed` گرفت).

```spl
index=booking_events event_group=UxIssue | stats count by event_type api
```

```spl
index=booking_events event_group=UxIssue api=book (event_type=slow_api OR event_type=left_while_waiting)
| stats count dc(terminal_id) by user_center_id doctor_name
```

## ۳.۲۳ صفحه‌ی اصلی و apphome: کارِ تکراری، نه حجمِ دانلود (2026-11-18)

**شکایت:** صفحه‌ی اصلی بدون کشِ مرورگر و آروان دیر بالا می‌آد و تا مدتی دکمه‌ها کار نمی‌کنن.

**اندازه‌گیری (build production، CPU ×۴، بدون کش):** تا لحظه‌ی `afterHydrate` (پرچمِ خودِ Next)، main thread حدود ۱۰ تا ۱۵ ثانیه مشغوله و ~۹۵٪ش JSه (trace کروم؛ style/layout حدود ۱ ثانیه). HTML فقط ~۲۸۸ المانه ولی React حدود ۲۸۰ fiber رو hydrate می‌کنه و بعدش ۱۳ تا ۱۵ commitِ دیگه میاد.

**روشِ قابل‌اتکا (بخشِ ۵ هم ببین):** زمان روی سرورِ مشترک بینِ ۸ تا ۱۴ ثانیه نوسان داشت، پس مقایسه با شمارشِ قطعی انجام شد:
- *precise coverage* ی V8 تا `afterHydrate` (کدِ اجراشده و تعدادِ فراخوانی، نگاشت با source map به فایل)؛
- شمارشِ commitها و fiberهایی که واقعاً کار کردن با hook شبیهِ React DevTools (`fiber.flags & PerformedWork`). **دام:** مقایسه‌ی `memoizedProps` با `alternate` به‌خاطرِ double-buffering، fiberهای commitِ قبلی رو هم می‌شمره و عدد رو بزرگ نشون می‌ده.

**مقصرها و اصلاح (هیچ‌کدوم منطق رو عوض نمی‌کنه):**

| مقصر | قبل | اصلاح |
|---|---|---|
| `Fragment`/`Fragment2` در هر رندر همه‌ی فلگ‌های `fragment::` رو از نو ارزیابی می‌کردن (`features.tsx`) | ~۲٬۸۰۰ فراخوانی + ۲٬۱۰۰ `evalFeature` تا hydrate | جواب تا عوض‌شدنِ تعریفِ فلگ‌ها/attributeها/URL/override دوباره استفاده می‌شه (`memoizeByEvaluationState`) |
| `GrowthbookGlobalContext` با هر `featuresVersion` همه‌ی فلگ‌ها رو ارزیابی می‌کرد | ~۲۳٬۰۰۰ فراخوانیِ GrowthBook | همون کش. همه‌ی فلگ‌ها مثلِ قبل ارزیابی می‌شن (exposureِ آزمایش‌ها دست نخورده)؛ GrowthBook usage و exposure رو برای هر مقدار فقط یک‌بار گزارش می‌کنه، پس تکرارِ حذف‌شده اثری نداشت (تستِ `features.spec.ts`) |
| `useResponsive` با `react-responsive`: هر hook query و `matchMedia` و listenerِ خودش | ~۹٬۲۰۰ فراخوانی | یک جفت `MediaQueryList` مشترک با `useSyncExternalStore`؛ قراردادِ «تا mount هر دو false» حفظ شده |
| `_app`: هر stateِ خودش (سوییچِ GTM، storeِ لاگین که فقط effectها می‌خونن، …) کلِ صفحه رو دوباره رندر می‌کرد | ۳ رندرِ کامل بعد از hydrate | درختِ providerها و صفحه روی صفحه/props/وضعیتِ router memo شده |
| `Header`/`Footer`/`CompactFooter` با هر رندرِ layout (KeepAlivePages صفحه رو از نو می‌سازه) دوباره رندر می‌شدن، با propsِ عوض‌نشده | ~۱۵۰ fiber در اکثرِ commitها | `React.memo` (propsشون فقط flagهای ساده‌ست) |
| cacheGroupِ `commons` با نامِ ثابت: هر ماژولی که ۴+ chunk (async هم) استفاده می‌کردن یک فایلِ ۱.۱MB روی همه‌ی صفحه‌ها | JSِ initial ‏`/` ۳.۳۵MB، `/apphome` ۳.۰۴MB | بی‌نام؛ هر صفحه فقط chunkهای مشترکِ واقعیِ خودش. `/` ۲.۰MB، `/apphome` ۱.۴MB، `/s` ۱.۹MB، `/dr` ۲.۰MB |
| شیتِ پرداختِ معلق، نوارِ پیش‌نمایشِ قیمت، قابِ ابزارکِ همدست استاتیک در `_app` (سمتِ سرور هیچ رندری ندارن) | کارتِ محصولِ سرچ و پروژه‌ی Plasmicش در `_app` | `next/dynamic` با `ssr:false`؛ قابِ همدست موقعِ بازشدنِ انتخابگر prefetch می‌شه |
| صفحه‌ی اصلی از barrelِ `@/modules/doctorHome` import می‌کرد | فیدِ پزشک و منشی برای هر بیمار | import مستقیمِ همون چهار فایل |
| بوت‌استرپِ پلاس وسطِ hydrate | SDK + سه درخواستِ کاتالوگ | اولین idle یا اولین لمس، هرکدوم زودتر |

**نتیجه (build production، یک سرور، ۳ اجرا برای هر نسخه به‌تناوب، مرورگر با دامنه‌ی `local.paziresh24.com` نگاشت‌شده به سرورِ محلی — با IP خامِ سرور، hydration mismatch می‌خورد و React کلِ root رو دوباره رندر می‌کرد، که روی production نیست):**

| معیار | `/` main | `/` جدید | `/apphome` main | `/apphome` جدید |
|---|---|---|---|---|
| فراخوانیِ JS از لود تا ۵ ثانیه بعد از hydrate (میانگین) | ~۴۲۰ هزار | ~۲۸۵ هزار (**−۳۲٪**) | ~۴۴۸ هزار | ~۳۰۴ هزار (**−۳۲٪**) |
| JSِ parse‌شده در همون بازه | ۳.۷۸MB | ۲.۷۷MB | ۳.۵۴MB | ۲.۷۰MB |
| JSِ initial در build-manifest | ۳.۳۵MB | ۲.۰۲MB | ۳.۰۴MB | ۱.۴۱MB |
| commitهای React بعد از hydrate | ۱۴–۱۶ | ۱۶–۱۷ | ۱۸ | ۱۸–۱۹ |

تستِ کلیک (جستجو، تایپ، Enter → `/s/`، Back، دیالوگِ شهر، شیتِ ورود، منو، جستجوی apphome) روی هر دو نسخه سبز؛ اسکرین‌شاتِ `/`، `/apphome` و حالتِ تایپ‌شده بایت‌به‌بایت یکسان. روی همین مسیر main خطای hydration ‏#418 داد و نسخه‌ی جدید هیچ.

**بودجه‌ی حجم (CI):** `scripts/check-initial-chunks.js` حالا برای `_app`، `/`، `/apphome`، `/s` و `/dr` سقفِ JSِ initial داره (`PAGE_BUDGET_KB`، اندازه‌ی بعد از همین بخش + ~۵٪). jobِ `initial-chunks` هر بار که imageِ CI ساخته می‌شه اجرا می‌شه، نه فقط با تغییرِ `_app`/layout. روی buildِ قبل از این بخش هر پنج صفحه قرمز می‌شد (مثلاً `/` ‏۳۳۴۶KB > ۲۱۲۰KB). رشدِ لازم: عدد رو در همون MR بالا ببر و دلیلش رو بنویس؛ صفحه سبک‌تر شد: عدد رو پایین بیار.

**تله‌ها:**
- حجمِ کمتر لزوماً CPUِ کمتر نیست: V8 ماژول‌هایی رو که اجرا نمی‌شن فقط سطحی parse می‌کنه. با ۱MB کمتر، زمانِ مشغول‌بودن تقریباً عوض نشد؛ کارِ تکراری مقصر بود.
- هر `next/dynamic` که بعد از hydrate لود می‌شه یک commit می‌سازه؛ اگه ساختارِ بالای سرش memo نباشه، اون commit بخشِ بزرگی از صفحه رو دوباره رندر می‌کنه.
- **فایلِ فلگ‌های GrowthBook:** هر بازدیدِ سرد ۴۹۲KB gzip (۱.۱۹MB خام، ۳۲۶ فیچر) دانلود می‌کنه؛ دو فیچر نصفشن (`use-katibe-payment-for-earnest-factor` ‏۴۶۶KB و `workhour-office-date-exception` ‏۲۹۸KB، لیستِ آیدی). تصمیمِ owner (2026-11-18): فعلاً دست نخوره.
- `src/common/fragment/growthbookGlobalContext.spec.tsx` روی main هم hang می‌کنه (mockش هنوز `src/pages/_app` رو mock می‌کنه، ولی کد GrowthBook رو از `@/common/growthbook/client` می‌گیره).

---
## ۳.۲۴ کتابخونه‌های سنگین و تکراری در JS همه‌ی صفحه‌ها (2026-11-18)

### lodash کامل دیگه با importهای Plasmic نمیاد

**مشکل:** `lodash` هم در `experimental.optimizePackageImports` بود و هم در `modularizeImports`. در Next 14.1 اولی برنده‌ست. پس `import { uniq } from "lodash"` (کد تولیدی Plasmic در `.plasmic/**`، و دو فایل در `src`) به `__barrel_optimize__?names=uniq!=!lodash` تبدیل می‌شد. `lodash.js` یه فایل UMDه، barrel نیست. `next-barrel-loader` نمی‌تونه exportهاش رو جدا کنه و برمی‌گرده به `export * from "lodash.js"`. نتیجه: **کل lodash** توی chunkی که صفحه‌ی اصلی لود می‌کنه.

**اصلاح:** `lodash` از `optimizePackageImports` حذف شد. حالا قانون `modularizeImports.lodash` (که خود Next هم پیش‌فرض داره) اعمال می‌شه و `uniq` می‌شه `lodash/uniq`.

**شاهد (بدون build):** خروجی واقعی `transform` از `next/dist/build/swc` با config خود پروژه روی `PlasmicRecentSearch.tsx`:
- قبل: `import { reverse as __lib_lodash__reverse } from "__barrel_optimize__?names=reverse!=!lodash"`
- بعد: `import __lib_lodash__reverse from "lodash/reverse"`

همین برای `isEqual` در `otpCode.tsx` و `template`/`templateSettings` در `booking/views` هم درست شد. webpack production فقط روی lodash:

| | min | gzip |
|---|---|---|
| `{ uniq } from 'lodash'` (کل فایل) | ۷۰.۸KB | ۲۴.۹KB |
| `uniq` + `random` + `reverse` (همه‌ی importهای Plasmic) | ۹.۵KB | ۳.۳KB |
| هر شش عضو با `isEqual` و `template` | ۲۳.۶KB | — |

`template` و `templateSettings` ماژولار همون object رو به اشتراک دارن، پس `templateSettings.interpolate = /{{…}}/g` در فلوی نوبت مثل قبل کار می‌کنه. هیچ وابستگی کلاینتی (`@plasmicapp`، `@plasmicpkgs`، `antd`، `@ant-design`) `lodash` کامل رو require نمی‌کنه. تست: `src/common/utils/lodashModularImports.test.ts` خروجی هر عضو رو با build کامل مقایسه می‌کنه.

### jalali-moment از مسیر اولیه‌ی همه‌ی صفحه‌ها بیرون رفت

`jalali-moment` همراه `moment` (بدون localeها، چون Next اون‌ها رو ignore می‌کنه) **۷۷.۷KB min / ۲۴.۵KB gzip** حجم داره. `moment` خالی در هیچ مسیر اولیه‌ای نبود. سه زنجیره‌ی import ایستا اون رو به صفحه‌ها می‌رسوند:

| زنجیره | اصلاح |
|---|---|
| `_app` ← `PendingPaymentSheet` | با `DeferredGlobalSheets` در §۳.۲۳ حل شد: شیت فقط وقتی پرداخت معلق ثبت شده باشد بار می‌شود. |
| `_app`/`index`/`apphome` ← `userInfo` ← `clearDoctorHomeViewSelection` ← `selectedDate` | `selectedDate.ts` دیگه به `jalali-moment` نیاز نداره. `todayGregorian` و `isWithinDriftWindow` با `Date` ساده بازنویسی شدن، دقیقاً با رفتار moment: parse سخت‌گیر، `new Date(y, m, d)` و diff روزانه با اصلاح offset و truncate. حتی نیمه‌شبی که به‌خاطر DST وجود نداره (تهران قبل از ۲۰۲۳) همون نتیجه‌ی moment رو می‌ده. یه بازنویسی ساده‌تر با تقویم UTC اونجا ۴ اختلاف داشت. |
| `index` ← barrel `@/modules/doctorHome` | در §۳.۲۳ حل شد: `index` تکه‌ها را مستقیم import می‌کند. |

**گراف import ایستا** (اسکریپت chain، فقط `import` ایستا):

| entry | فایل‌های `src` قبل ← بعد | پکیج‌های حذف‌شده |
|---|---|---|
| `_app` | ۲۵۷ ← ۲۲۱ | `jalali-moment`، `@persian-tools/persian-tools` |
| `index` | ۳۴۱ ← ۱۳۰ | `jalali-moment`، `lodash`، `vaul`، `react-spring`، `uuid`، … |
| `apphome` | بدون `jalali-moment` | — |

⚠️ این عددها گراف منبع هستن، نه خروجی webpack. ممکنه webpack قبلاً بخشی از barrel رو tree-shake می‌کرده. حجم واقعی chunkها رو بعد از build بعدی با `ANALYZE=true` بسنجید.

**یه برد جانبی:** `useSelectedDateStore` موقع ساخته شدن، روی هر صفحه دو بار `moment(..., true)` صدا می‌زد. parse سخت‌گیر `jalali-moment` روی سرور ما حدود ۰.۹ms طول می‌کشه، یعنی ۱۰ برابر `moment` خالی. این هزینه حذف شد.

**تست‌ها:** `selectedDate.spec.ts` نسخه‌ی جدید رو با کد moment قبلی مقایسه می‌کنه: روزهای اطراف تغییر DST در ۲۰۱۷ تا ۲۰۲۲، سال‌های کبیسه، سال‌های ۰ تا ۹۹ و تاریخ‌های نامعتبر. با `TZ=Asia/Tehran`، `America/Sao_Paulo`، `Europe/London` و `UTC` اجرا شد. `pendingPaymentSheetGate.spec.tsx` هم load، relay و دست‌به‌دست شدن listenerها رو چک می‌کنه.

### `classNames` کش جدا لازم نداره (بررسی)

`classNames` همون `twMerge(clsx(...))`ه. خود `tailwind-merge` (نسخه‌ی 1.10) یه کش LRU با ظرفیت ۵۰۰ داره که کلیدش همون رشته‌ی join‌شده‌ست. پس یه memo دیگه روی رشته‌ی ورودی همون کار رو تکرار می‌کنه: هر دو روی سرور ما حدود ۲µs برای هر صدا زدن. هزینه‌ی واقعی cache miss هست (حدود ۱۰۰µs برای یه رشته‌ی جدید). اگه تعداد رشته‌های یکتای یه صفحه از ۵۰۰ بیشتر بشه، ارزش داره `cacheSize` با `extendTailwindMerge` بزرگ‌تر بشه. خروجی عوض نمی‌شه، ولی اول باید تعداد کلیدهای یکتا روی صفحه‌های واقعی شمرده بشه. فعلاً تغییری داده نشد.
---

## ۳.۲۵ باکس جستجوی بسته‌ی صفحه‌ی اصلی بدون پلاسمیک (facade) (2026-11-18)

**تصمیم مالک:** صفحه‌ی اصلی نباید برای رسم اولش کد پلاسمیکِ باکس جستجو رو لود کنه. تا الان `src/pages/index.tsx` خود `PlasmicSearch` رو مستقیم import می‌کرد و `/apphome` هم همون رو در SSR رسم می‌کرد، پس کل درخت باکس (لیست پیشنهاد، «نتایج» فوری با `SearchRequest`/`SearchResults`/`ProductCard`، انتخاب شهر با `LocationView`/`LocationList`/`ListItem`، `TextInput`) توی لود اول بود، فقط برای اینکه یه باکس بسته نشون بده.

**الان (مرحله‌ی ۱):** باکس **بسته** روی `/` و هر دو نسخه‌ی `/apphome` یه کامپوننت ساده‌ی React‌ه (`searchBoxFacade.tsx`). باکس پلاسمیک فقط با اولین قصد کاربر لود و mount می‌شه و از اون به بعد همه‌چی خود پلاسمیکه. حالت باز دست نخورده (بازنویسی‌ش مرحله‌ی ۲ه).

- **همون ظاهر، همون DOM:** facade همون المان‌ها رو با همون تودرتویی و همون کلاس‌ها رسم می‌کنه و همون فایل‌های `*.module.css` پلاسمیک (`PlasmicSearch`، `PlasmicSearchInput`، `PlasmicSearchTextInput`، `plasmic.module.css`) و همون آیکن‌ها رو import می‌کنه. پس استایل نمی‌تونه از پلاسمیک جدا بشه و selectorهای عمقی صفحه (`[&>div>div>div]…` برای قاب آبی ۲px موبایل) دست نخورده کار می‌کنن. شناسه‌ها (`searchInput`/`searchInput23`)، `name`، placeholder، `autoComplete`، `data-clarity-unmask`، `data-fragment-*` (برای e2e) و انیمیشن hint هم همونه. فقط یه `data-search-facade` اضافه داره که هیچ استایلی نمی‌خونه‌ش.
- **قصد کاربر:** `pointerdown`/`touchstart` فقط دانلود رو شروع می‌کنه (اسکرولی که روی باکس شروع بشه باکس رو عوض نمی‌کنه). کلیک روی متن/×/آیکن جستجو/شهر، focus با کیبورد، تایپ و Enter باعث جابه‌جایی می‌شن. هر چیزی هم که بدون دست زدن به باکس بازش کنه: `isOpenSuggestion` در store (جستجوهای اخیر، `defaultOpen`)، و کلید `p24_search_recovery_text` در sessionStorage.
- **جابه‌جایی:** باکس پلاسمیک توی همون جا و به شکل بسته mount می‌شه و کاری که کاربر روی facade کرده **از طریق خود DOM پلاسمیک** دوباره اجرا می‌شه (`replayFacadeIntent.ts`): focus، کلیک روی همون المان، متنِ تایپ‌شده با رویداد `input`، و Enter. پس همون handlerهای امروز اجرا می‌شن، با همون رویدادها: Splunk ‏`suggestion_open` (موبایل)، Clarity ‏`searchBoxOpen` (دسکتاپ)، GrowthBook ‏`search_query`، و همون URLها. اگه کد از قبل توی حافظه باشه، این کار داخل خود gesture کاربر (`flushSync`) انجام می‌شه تا focus (و کیبورد گوشی) مال کاربر بمونه. اگه نه، facade تا رسیدن کد سر جاش می‌مونه و متن تایپ‌شده رو نگه می‌داره.
- **باز شدن از بیرون** (جستجوی اخیر): باکس پلاسمیک اول بسته mount می‌شه و commit بعدی باز می‌شه، درست مثل باکسی که از قبل mount بوده. متن جستجوی اخیر هم نگه داشته می‌شه، چون wrapper ‏`defaultInputValue` رو به محض باز شدن پاک می‌کنه.
- **چیزهایی که عوض نشد:** `Suggestion` و hookهاش مثل قبل اجرا می‌شن (از جمله درخواست `seapi/v1/suggestion` و رویداد `suggestionEvents.view`). `SearchGlobalContextsProvider` (و CSSهای سراسری `EmbedCss`) هم سر جاشه. `/s/`، دکمه‌ی جستجوی هدر و تب بیمار خانه‌ی پزشک هم دست نخوردن. فلگ GrowthBook هم نداره.

**چی از لود اول بیرون رفت** (تخمین از روی importها، build گرفته نشد): `PlasmicSearch` (~۱۰۷KB سورس)، `PlasmicSearchInput`، `PlasmicSearchTextInput`، `PlasmicSearchResultQs`، `PlasmicSearchContentSuggestion`، `PlasmicSearchResultSimple` → `SearchContentItem` → `PlasmicSearchRequest` (~۹۴KB) → `PlasmicSearchResults` (~۱۰۱KB) → `PlasmicProductCard` (~۱۴۸KB)، `PlasmicLocationView`، `PlasmicLocationList`، `PlasmicListItem`، `PlasmicTextInput` (factor) و `SideEffect`. روی هم حدود ۶۰۰KB سورس TS. `Dialog`/`Button` و runtime پلاسمیک می‌مونن، چون `LocationSelectionScript`، `RecentSearch` و `HomePageShortcuts` هم ازشون استفاده می‌کنن. عدد دقیق gzip رو باید از build گرفت.

**تست:**
- `searchBoxFacade.parity.spec.tsx`: هر دو باکس (پلاسمیک و facade) در موبایل و دسکتاپ، با و بدون layout خانه‌ی اپ و در ۷ حالت (خالی، با متن، اطراف من، hint صفحه، hint متحرک و در حال رفتن، overlay) رندر می‌شن و markup باید یکی باشه. CSS moduleها mock شدن تا هر کلاس اسم فایلش رو هم داشته باشه، پس «همون قانون CSS» ثابت می‌شه. HTML سرور (درخت دسکتاپ) حتی با ترتیب کلاس‌ها یکیه. اگه پلاسمیک دوباره generate بشه، این تست می‌گه facade کجا باید عوض بشه.
- `suggestion.facade.spec.tsx`: هر gesture (تپ، تایپ بلافاصله بعد از تپ، Enter، شهر، آیکن جستجو، جستجوی اخیر، باز شدن از store، focus با کیبورد) یه بار روی باکس امروز و یه بار روی facade اجرا می‌شه، هم وقتی کد از قبل دانلود شده و هم وقتی هنوز در راهه، در موبایل و دسکتاپ. رویدادها (Splunk، Clarity، GrowthBook، ناوبری) و حالت نهایی (باز بودن، focus، متن، دیالوگ شهر) باید یکی باشن. یه تست هم چک می‌کنه ماژول `PlasmicSearch` قبل از اولین قصد لود نشه.
- مرورگر (dev، Chromium محلی): باکس بسته‌ی facade و باکس پلاسمیک (بعد از جابه‌جایی) در ۳۹۰px@2x و ۱۲۸۰px **۰ پیکسل تفاوت** داشتن. قبل از قصد، chunk ‏`PlasmicSearch` درخواست نشد. تپ و تایپ فوری «قلب»: باکس باز، focus روی `searchInput22` (موبایل) / `searchInput` (دسکتاپ)، متن سالم و درخواست پیشنهاد برای «قلب» رفت.
- **هنوز روی گوشی واقعی تست نشده.** مهم‌ترین مورد iOS Safari‌ه: اولین تپ قبل از دانلود کد، facade اول focus می‌گیره و بعد focus به input پلاسمیک منتقل می‌شه (بیرون از gesture). باید دید کیبورد باز می‌مونه یا نه.

**تله:** facade باید همیشه با `PlasmicSearchInput`/`PlasmicSearchTextInput` هم‌قدم بمونه. هر تغییری توی پلاسمیک (مثلاً همگام‌سازی جدید) رو تست parity می‌گیره. پس اگه قرمز شد، facade رو درست کن، نه تست رو.

## ۳.۲۶ تکه‌های سراسری `_app`: چی مال کیه، و کدوم‌ها از بار اول صفحه‌ی اصلی بیرون رفتن (2026-11-18)

**سؤال:** هر چیزی که `_app` و `Provider` سوار می‌کنن روی **همه‌ی** صفحه‌ها hydrate می‌شه، از جمله `/` و `/apphome` که تقریباً همه‌ی بازدیدکننده‌هاش بیمار یا مهمانن. کدوم تکه‌ها فقط مال پزشک، پیام‌رسان (Hami) یا ابزارک‌های همدست‌ان و می‌شه بدون عوض شدن رفتار برای هیچ‌کس عقب انداختشون؟

قبل از هر تغییر، هر تکه کامل خونده شد. «هزینه‌ی استاتیک» = ماژول‌هایی از کد خودمون که **فقط** از راه همین تکه به گراف import ایستای `_app` می‌رسن (`import()` دینامیک حساب نیست؛ مثل `chain2.py`). عدد بایت، سایز سورس‌ه، نه gzip.

### نقشه

| تکه | چی کار می‌کنه | مال کی / کدوم مسیر | باید از اولین رندر باشه؟ | هزینه‌ی استاتیک (انحصاری) | تصمیم |
|---|---|---|---|---|---|
| `GrowthBookProvider` | فلگ‌ها برای همه‌ی کامپوننت‌ها | همه | بله | — | بمونه |
| `QueryClientProvider` | کش react-query | همه | بله | — | بمونه |
| ↳ بازیابی/ذخیره‌ی کش خانه‌ی پزشک (`doctorHomeQueryPersist`) | موقع ساخت کلاینت از localStorage می‌خونه؛ با هر تغییر کش، کلیدهای `doctorHome`/`getNotifications`/`feedbacks`/… رو ذخیره می‌کنه؛ بعد از logout پاک می‌کنه | عمدتاً پزشک، ولی کلیدهایی مثل `feedbacks` و `getNotifications` برای بیمار هم پر می‌شن و **نوشته می‌شن** | بازیابی باید قبل از اولین رندر خانه‌ی پزشک باشه | ۰ (ماژول ۳.۵KB رو `userInfo` و `entryPoint` هم import می‌کنن) | بمونه: برای بیمار no-op نیست (نوشتن داره) |
| `LoginModalProvider` + `LoginModal` | context بازکردن شیت ورود؛ خودِ شیت | همه (بیمار برای ورود) | context بله؛ شیت نه (بسته‌ست) | `Modal` ← `DsDrawer` (باتم‌شیت داشبورد پزشک) + vaul + react-spring + lucide-react | **شیت تنبل شد** (`LazyModal`). اثرهای `LoginModal` (آزاد کردن قفل اسکرول موقع mount و عوض شدن مسیر) دست‌نخورده، چون خودِ `LoginModal` هنوز همیشه mount‌ه |
| `DoctorHomeEarlyRedirect` | دستگاه پزشک → خانه‌ی پزشک، قبل از paint | پزشک | **بله** (layout effect) | ۰.۷KB | بمونه |
| `EntryPoint` | `getMe`، وضعیت ورود، منشی، پاک‌سازی کش پزشک | همه | بله | ۱۴KB | بمونه |
| `AppBridge` (`useSetupAppBridge`) | `window.paziresh24` برای ابزارک‌ها (toast/modal/logger) + یه مودال | ابزارک‌های همدست | پل: بله (همون effect)؛ مودال: نه | همون `Modal` بالا | **مودال تنبل شد**؛ `window.paziresh24` مثل قبل |
| `GoogleOneTap` | ورود با گوگل برای مهمان | مهمان | نه، ولی سبکه | ۲.۴KB | بمونه |
| `OfflineBanner` | اعلان «بدون اینترنت» + `html[data-offline]` | اپ جدید | بله (گارد نوشتن) | ۴.۳KB | بمونه |
| `ToastHaptics`, `PressFeedback`, `Toaster` | لرزش toast، بازخورد لمس، toastها | همه | بله | کم | بمونه |
| `Splash` شریک | اسپلش ۶۰۰ms سایت شریک | شریک‌ها | بله | کم | بمونه |
| `useOfflineAppointmentsSync` | کپی نوبت‌های بیمار روی دستگاه (اپ جدید، فقط وقتی وارد شده) | **بیمارِ** واردشده در اپ جدید (نه پزشک) | hook بله؛ خودِ sync نه | `sync.ts` + `getBooks` + `getAppointmentDoctor` + `getDoctorExpertise` + `getDisplayDoctorExpertise` (۶ ماژول، ۹.۸KB) | **`sync.ts` دینامیک شد**؛ شرط‌ها و زمان‌بندی (mount، visibility، online) همون |
| Plasmic `GlobalContextsProvider` | Auth، Fragment، Growthbook، Splunk، PWA، `HamdastAppsSelectorModalProvider`، EmbedCss | صفحه‌های Plasmic (همه) | بله (داده‌ی Plasmic) | ۱۷ ماژول، ۴۷KB | فایل generate‌شده دست نخورد |
| ↳ `HamdastAppsSelectorModalProvider` | انتخاب‌گر ابزارک (لیست، مودال، اجرای ابزارک) | دستیار پیام‌رسان (`chatAssistantNoWidgets`) و صفحه‌های Studio («Open Modal») | provider بله؛ انتخاب‌گر نه | انتخاب‌گر ۱۲KB + `prefetchOneApp`/`one-app`/`appUrl`/`getPageFromOneAppData` + classnames + `Modal` | **provider ارزون شد**: انتخاب‌گر (`apps-selector-modal-view.tsx`) با اولین `open` لود می‌شه؛ `open` قبلش صف می‌شه و همون آرگومان‌ها اجرا می‌شن |
| `PlasmicRootProvider` | ریشه‌ی Plasmic | همه | بله | — | بمونه |
| `NavigationPerf`, `BookingUxIssueRum` | prefetch/fade/RUM جابه‌جایی؛ رویداد مشکل نوبت | همه | بعد از mount | ۳۹KB و ۲۴KB | بمونه (پزشک/Hami نیستن؛ کاندید بعدی: لود بعد از idle) |
| `PendingPaymentSheet`, `VisitPricePreviewBar` | | | | قبلاً تنبل شدن | — |
| `SettingsSyncRunner` | صف تغییرات تنظیمات پزشک و پیامک‌های نوبت (localStorage) | پزشک/منشی | فقط وقتی کسی وارد شده یا چیزی در صفه | قبلاً هم `ssr:false` بود، ولی chunkش (APIهای تنظیمات) برای **هر** بازدیدکننده بعد از hydration لود و اجرا می‌شد | **گیت شد** (`SettingsSyncGate`): فقط وقتی وارد شده، دستگاه پزشکه، یا چیزی در صف مونده؛ بعد از mount دیگه unmount نمی‌شه |
| `Hydrate` | state سرور react-query | همه | بله | — | بمونه |
| `GlobalAudioHost` | پخش‌کننده‌ی صوت/ویدئوی پیام‌رسان بالای همه‌ی صفحه‌ها | Hami — ولی مصرف‌کننده‌ها (`MessageAttachments`، `VoiceCallMessage`، …) غیر از `/_/` روی `/patient` و `/sokan-preview/vardast` هم رندر می‌شن | context بله (پخش وسط جابه‌جایی صفحه ادامه داره) | ۲ ماژول، ۱۰KB؛ موتور wavesurfer از قبل تنبله | **بمونه**: شرط «فقط زیر مسیرهای Hami» برقرار نیست، و stub + host تنبل یه commit تأخیر روی هر به‌روزرسانی پخش اضافه می‌کرد؛ سود ~۲.۵KB gzip |
| `KeepAlivePages` | keep-alive سرچ | همه | بله | ۱۹KB | بمونه |
| `FloatingBottomNavigation` | ناوبری پایین اپ جدید و پزشک | اپ جدید/پزشک | بله | ۵KB (خود nav تنبله) | بمونه |
| `useNativePushAutoLink` | لینک بی‌صدای پوش اندروید به حساب | **هر** کاربر واردشده در اپ (نه فقط پزشک) | بعد از login | ۲.۳KB (`nativePush`/`inbox` رو `entryPoint` و Fragment هم دارن) | بمونه |
| `useNotificationPermission` | auto-subscribe اعلان (rasan) | واردشده | بعد از login | ۶KB | بمونه |
| najva، ارتقای توکن گذرگاه، RUM، GTM، Plus host، Risman/RoutedExternalScripts | | همه | بعد از mount / idle | کم یا از قبل دینامیک | بمونه |

### چی عوض شد (همه بدون عوض شدن رفتار)

- **`LazyModal`** (`src/common/components/atom/modal/lazyModal.tsx`): برای سه میزبانی که همیشه در `_app` هستن (شیت ورود، مودال `AppBridge`، انتخاب‌گر همدست). `Modal` واقعی با اولین باز شدن لود می‌شه و اولین idle هم پیش‌گرم می‌شه، پس در عمل موقع تپ آماده‌ست. ترتیبی که `Modal` واقعی می‌بینه همون قبلیه: اول بسته mount می‌شه و commit بعدی باز می‌شه (انیمیشن، `?sheets=` و قفل اسکرول دست‌نخورده) و بعدش mount می‌مونه. `Modal` بسته قبلاً هم چیزی رندر نمی‌کرد (پورتال‌ها فقط بعد از mount)، پس HTML سرور یکیه.
- **انتخاب‌گر همدست**: provider سبک موند (همون context، همون `GlobalActionsProvider` با `open`/`close`). `useHamdastAppsSelectorModal()` هنوز یه ref برمی‌گردونه؛ فرقش اینه که `current`ش حالا همیشه هست (قبلاً تا mount شدن null بود و صدا زدن بی‌اثر می‌موند). `close` قبل از اولین باز شدن همون کاری رو می‌کنه که `useModal.handleClose` برای انتخاب‌گر بسته می‌کرد (آزاد کردن شمارنده‌ی قفل اسکرول).
- **`SettingsSyncGate`**: کلیدهای localStorage صف‌ها به `settingsSyncPending.ts` رفتن تا ریشه بدون لود صف‌ها بفهمه چیزی منتظره یا نه. تنها فرق برای مهمانِ بی‌صف: یه خط `LOAD` در لاگ دیباگ `p24-sync-log` دیگه نوشته نمی‌شه.
- **`useOfflineAppointmentsSync`**: `import('./sync')` داخل همون شرط (اپ جدید + login + userId).

### نتیجه‌ی گراف ایستا (کد خودمون، بدون `import()`؛ بایت = سورس)

| | قبل | بعد |
|---|---|---|
| `_app` | ۱۵۱ ماژول، ۴۷۳KB، ۲۷ پکیج | **۱۳۲ ماژول، ۴۱۳KB، ۲۲ پکیج** |
| `_app` + `/` | ۲۱۴، ۶۰۳KB، ۲۷ | **۱۹۹، ۵۵۴KB، ۲۳** |
| `_app` + `/apphome` | ۲۰۵، ۵۷۸KB، ۲۷ | **۱۹۰، ۵۲۹KB، ۲۲** |
| `/` + `homePageBody` (dynamic با SSR، پس قبل از hydration لود می‌شه) | ۳۸۷، ۱٬۷۷۴KB، ۳۴ | ۳۸۱، ۱٬۷۵۸KB، ۳۳ |
| `/apphome` + محتوای بیمار | ۳۰۰، ۱٬۰۰۵KB، ۳۱ | ۲۹۵، ۹۹۰KB، ۳۰ |

پکیج‌هایی که از `_app` بیرون رفتن: vaul، react-spring، lucide-react، classnames (و react-dom/createPortal از راه `clientOnlyPortal`، که Next به‌هرحال لود می‌کنه).

**تله:** روی خودِ `/` و `/apphome` بیشتر این سود رو محتوای صفحه پس می‌گیره، چون `Modal` (و با اون `DsDrawer`، vaul، react-spring) از چند راه دیگه هم میاد: `useSearch` ← `visitPricePreview.tsx` (۱۹۳۴ خط، فقط برای پیش‌نمایش قیمت) ← `Modal`؛ `search/components/card` ← `badge` ← `Modal`؛ `ProductCard` Plasmic ← `visitPricePreview`؛ `PlasmicLocationSelectionScript` ← `.plasmic/Dialog` ← `sheetDialog` ← `Modal`. بزرگ‌ترین‌های `homePageBody`: `PlasmicTagsRow` ‏(۱۵۰KB)، `PlasmicProductCard` ‏(۱۴۸KB)، `visitPricePreview` ‏(۸۷KB)، `doctorCardV2/experiment` ‏(۵۲KB). قدم بعدی واقعی برای صفحه‌ی اصلی همین‌هان، نه `_app`.

### تست‌ها
`lazyModal.spec.tsx`، `settingsSyncGate.spec.tsx` (مهمان / بیمار واردشده / دستگاه پزشک / صف مونده)، `apps-selector-modal.spec.tsx`، `useOfflineAppointmentsSync.spec.tsx`.

## ۳.۲۷ کل باکس جستجو (پیشنهادها + انتخاب شهر) بدون پلاسمیک (2026-11-18)

**تصمیم مالک:** «کل باکس ساجسشن و شهر رو نیتیو کن». ویرایش این باکس از پلاسمیک (کار تیم آقای قانع) عمداً کنار گذاشته شد.

**الان:** هر جا `Suggestion` باکس پلاسمیک رو رسم می‌کرد (صفحه‌ی اصلی، هر دو نسخه‌ی `/apphome`، تب بیمار خانه‌ی پزشک، `/s/` و دکمه‌ی جستجوی هدر روی `/dr` و `/center`)، حالا یه باکس React ساده رسم می‌شه: `src/modules/search/view/suggestion/searchBox/`. همون props ‏`PlasmicSearch` رو می‌گیره و هیچ‌کدوم از `PlasmicSearch`، `PlasmicSearchInput`، `PlasmicSearchTextInput`، `PlasmicSearchResultQs`، `PlasmicSearchContentSuggestion`، `PlasmicLocationView`، `PlasmicLocationList`، `PlasmicListItem`، `TextInput` (factor) و `Button` دیگه لود نمی‌شن. facade و replay بخش ۳.۲۵ حذف شدن، چون خود باکس دیگه سبکه.

- **همون ظاهر:** همون المان‌ها با همون تودرتویی (selectorهای عمقی صفحه مثل `[&>div>div>div]` دست نخوردن)، همون کلاس‌ها از **همون فایل‌های `*.module.css`** پلاسمیک، همون آیکن‌ها، همون شناسه‌ها (`searchInput` دسکتاپ، `searchInput23` موبایل بسته، `searchInput22` لایه‌ی تمام‌صفحه‌ی موبایل)، placeholderها، انیمیشن hint، `data-fragment-*`، کلاس‌های `patient-field-*`، layout خانه‌ی اپ و استایل focus-visible (همون `useTrigger` پلاسمیک). `SearchGlobalContextsProvider` (و CSSهای سراسری `EmbedCss`) سر جاشه.
- **همون رفتار، قدم به قدم:** سه فیلد با رفتار جدا مثل قبل: باز شدن دسکتاپ (store ‏`false` + تگ Clarity ‏`searchBoxOpen` بعد از ۵۰۰ms)، باز شدن موبایل (Splunk ‏`suggestion_open` با `is_application:true`)، debounce ‏۶۰۰/۹۰۰ms، GrowthBook ‏`search_query` در هر کلید، URLهای Enter و آیکن جستجو برای هر فیلد، overlay، فلش برگشت، ×، کلیک ردیف پیشنهاد (`pushSearchHistory`، `buildSearchBoxUrl`، `onFocusChange()`)، `defaultValue`، `p24_search_recovery_text`، و attributeهای GrowthBook. state هم با معنای پلاسمیک نگه داشته شد: مقدارها mutable‌ان (هر رندر آخرین مقدار رو می‌خونه) و state‌ای که از یه prop شروع می‌شه با عوض شدن اون prop ریست می‌شه (`boxState.ts`). بدون این، «جستجوی اخیر» یه درخواست اضافه با متن خالی می‌فرستاد.
- **همون درخواست‌ها:** لیست پیشنهاد از همون `ApiRequest` با همون props می‌ره (URL خام، هدر `apikey`، پارامتر `university` سایت‌های همکار، کلید react-query)، پس spinner، کش و `suggestion_view` مثل قبله. لیست شهر/استان (`clinic/v2/baseinfo`) هم اولین بار با اولین باز شدن دیالوگ شهر درخواست می‌شه.
- **انتخاب شهر** یه chunk جداست (`searchBoxCityDialog.tsx`): با اولین تماس با باکس (`pointerdown`) دانلود و با اولین باز شدن دیالوگ mount می‌شه. پوسته‌ی دیالوگ همون `.plasmic/Dialog` سایته (Radix دسکتاپ، باتم‌شیت موبایل).
- **نتایج فوری** («نتایج»، فلگ `is_instant_search_enabled` که برای همه خاموشه) هنوز همون زیر‌درخت پلاسمیک `SearchResultSimple`ه و فقط وقتی قراره نشون داده بشه دانلود می‌شه.
- **تنها تفاوت DOM:** `Fragment2` فلگ‌های `fragment::*` رو به‌عنوان prop به ریشه‌ی باکس پلاسمیک می‌داد که بعضی‌هاش attributeهای بی‌معنی DOM می‌شدن. باکس جدید اون‌ها رو نداره (facade بخش ۳.۲۵ هم نداشت). هیچ استایل یا کدی اون‌ها رو نمی‌خونه.
- فلگ GrowthBook نداره.

**اندازه‌گیری** (build production، `.next/build-manifest.json`، JS اولیه‌ی خام؛ مقایسه با build ‏facade):

| صفحه | facade | native |
|---|---|---|
| `/` | 1345KB | 1345KB |
| `/apphome` | 1340KB | 1341KB |
| `/s/[[...params]]` | 1895KB | 1907KB (+۱۲KB، gzip +۴KB) |

اثر اصلی بعد از لود اوله:

| | قبل | الان |
|---|---|---|
| صفحه‌ی اصلی، اولین تپ روی باکس | chunk ‏`PlasmicSearch`: ۱۹ فایل، 549KB خام / 136KB gzip، قبل از باز شدن | هیچ دانلودی، باز شدن در همون gesture |
| صفحه‌ی اصلی، اولین کلیک روی شهر | همون 549KB | 107KB خام / 34KB gzip (دیالوگ، یه بار) |
| `/s/`، لود صفحه | preload ‏`PlasmicSearch`: 421KB خام / 94KB gzip | ۰ (باکس با ۱۲KB توی JS خود صفحه‌ست) |
| `/s/`، اولین کلیک روی شهر | – | 22KB خام / 7KB gzip |

**تست:**
- `searchBox.parity.spec.tsx`: هر سناریو یه بار با `PlasmicSearch` واقعی (از طریق `plasmicSearchComponent` که فقط برای تسته) و یه بار با باکس جدید، در موبایل و دسکتاپ، از داخل `Suggestion` اجرا می‌شه و این‌ها باید یکی باشن: DOM در هر checkpoint (با portal)، focus، payload کامل Splunk/Clarity/GrowthBook، درخواست‌ها (URL، params، headers)، `router.push` و `changeRoute`، store، کوکی‌ها، localStorage ‏`history` و sessionStorage. سناریوها: بسته (خانه، layout اپ، اطراف من، متن URL)، تپ و لود پیشنهادهای محبوب، تایپ/×/فلش برگشت/بدون نتیجه، کلیک ردیف، Enter با پارامترهای صفحه، آیکن جستجو، overlay، focus کیبورد، جستجوی اخیر، دکمه‌ی هدر، session recovery، GrowthBook آماده و نتایج فوری با/بدون فلگ، remount با متن URL، دیالوگ شهر (استان ← شهر ← انتخاب، جستجو، همه شهرها، اطراف من، بستن). HTML سرور هم با ترتیب کلاس‌ها یکیه. یه تست هم چک می‌کنه هر کلاس از همون فایل CSS خونده بشه که کد پلاسمیک می‌خونه (چون next/jest همه‌ی CSS moduleها رو یه proxy می‌کنه). CI: job ‏`search-box-unit` (۵ suite).
- مرورگر (build production هر دو، Chromium، 390px@2x و 1280px، داده‌ی پیشنهاد ثابت): بسته، باز، تایپ‌شده با پیشنهادها، دیالوگ شهر، استان ← شهرها، جستجوی شهر، `/s/` بسته و باز، خانه‌ی اپ بسته، و «اطراف من» (خانه و خانه‌ی اپ): **۰ پیکسل تفاوت** در همه‌ی ۲۲ حالت. (آواتار پزشک‌ها و نتایج زنده‌ی `/s` پنهان/برش خوردن چون بین دو سرور فرق دارن و مال باکس نیستن؛ `terminal_id` ثابت شد چون شاخه‌ی آزمایش hint خانه از روی اون انتخاب می‌شه. تنها پیکسل‌های متفاوت باقی‌مونده، ۱۸ پیکسل روی دکمه‌ی «ورود» هدر `/apphome` دسکتاپه، بیرون از باکس.) حالت باز `/apphome` جدا گرفته نشد (input روی layout جدید با Playwright قابل کلیک نبود، در هر دو build)؛ DOMش با تست parity پوشش داده شده.
- **هنوز روی گوشی واقعی تست نشده.**

**تله:** اگه کسی باکس رو توی پلاسمیک عوض کنه و sync کنه، باکس سایت عوض **نمی‌شه** و تست parity قرمز می‌شه. اون موقع باید تغییر رو دستی به `searchBox/` آورد، نه اینکه تست رو عوض کرد.

## ۳.۲۹ ارتقای Next به ۱۴.۲ (14.1.0 → 14.2.35) (2026-11-18)

**چرا:** وصله‌های امنیتی (14.1.0 در npm deprecated‌ه به‌خاطر آسیب‌پذیری)، رفع باگ‌ها، و runtime کلاینت. قرار بود رفتار هیچ‌جا عوض نشه.

### چی عوض شد

- `package.json`: فقط `next` ‏14.1.0 → 14.2.35 (`@next/env`، `@swc/helpers` 0.5.5 و باینری‌های SWC هم همراهش). `@next/third-parties` ‏(15.3.4)، `next-translate` ‏1.6.0 و `@next/bundle-analyzer` با 14.2 سازگارن و دست نخوردن. `@next/font` جایی import نمی‌شه.
- `next.config.js`: `rc-util`، `rc-picker`، `rc-pagination` و `@ant-design/icons-svg` به `transpilePackages` اضافه شدن. **دلیل:** از 14.2 هر چی در `optimizePackageImports` هست (مال ما و لیست پیش‌فرض خود Next، از جمله `antd`) خودکار به `transpilePackages` هم اضافه می‌شه. پس باندل سرور صفحه‌ها (pages) دیگه `antd/lib` رو require نمی‌کنه و نسخه‌ی `es` رو باندل می‌کنه. اون کد مستقیم `rc-util/es/...` و مشابهش رو import می‌کنه. اگه اینا external بمونن، Node فایل‌های ESMی رو لود می‌کنه که importهاشون پسوند ندارن، و build با `ERR_MODULE_NOT_FOUND` / `Failed to collect page data for /factor/v3` می‌شکنه. باندل کردن این چهار پکیج همون توصیه‌ی خود antd برای pages router‌ه. روی کد کلاینت اثر قابل‌دیدنی نداره (پایین).
- lodash: لیست پیش‌فرض `optimizePackageImports` و قانون پیش‌فرض `modularizeImports.lodash` در 14.2 با 14.1 یکیه. در هیچ source mapی `lodash/lodash.js` نیست و `lodashModularImports.test.ts` سبزه (§۳.۲۴ سر جاشه).

### اندازه‌ی JS اولیه (`build-manifest`، `_app` + صفحه، gzip سطح ۹)

| صفحه | قبل خام / gz | بعد خام / gz |
|---|---|---|
| `_app` | 1271 / 394KB | **1252 / 397KB** |
| `/` | 1331 / 415KB | **1312 / 418KB** |
| `/apphome` | 1327 / 414KB | **1308 / 416KB** |
| `/s/[[...params]]` | 1888 / 594KB | **1872 / 597KB** |
| `/dr/[slug]` | 2032 / 634KB | **2013 / 636KB** |

تعداد فایل‌های اولیه همون (23/26/26/42/44)؛ `check-initial-chunks.js` سبز. بیشترِ تفاوت از اینجاست: `lib-lucide-react` ‏61→38KB (barrel optimization حالا واقعاً کار می‌کنه)، runtime خود Next (`lib-next` + `webpack` + `main`) ‏+6.3KB خام / +2KB gz (یعنی runtime **سبک‌تر نشد**)، و `plasmic` ‏−1KB خام ولی +1.7KB gz (حالا از SWC رد می‌شه چون در `optimizePackageImports`ه). جمعاً حدود ۱۹KB خام کمتر و ۳KB gzip بیشتر.

### CSS: یه تغییر رفتاری واقعی

در 14.2، `react-loadable-manifest` برای هر `next/dynamic` همه‌ی فایل‌های CSS گروه chunkش رو داره (۶۹ → ۳۰۷ ورودی CSS). پس CSS کامپوننت‌های dynamicی که در SSR رندر می‌شن حالا از اول در `<head>` لینک می‌شه. قبلاً بعضی‌هاشون رو JS بعد از لود chunk تزریق می‌کرد. CSS که از اول لود می‌شه (render-blocking):

| صفحه | قبل | بعد |
|---|---|---|
| `/` | ۲ فایل، 541KB خام / 87KB gz | ۹ فایل، 561KB / 92KB |
| `/apphome/` | ۴ فایل، 604KB / 98KB | ۹ فایل، 561KB / 92KB |
| `/s/` | ۵ فایل، 799KB / 126KB | ۱۲ فایل، 773KB / 123KB |

قوانین CSS همونن (قبلی‌ها همه هستن، به‌علاوه‌ی CSS کامپوننت‌هایی مثل `RaviSummery`). اسکرین‌شات بعد از لود یکسانه. FCP در ۶ بار اجرا تفاوت معناداری نداشت (نویز ±۲۰۰ms).

### هدرها

- `/rate-us/`: قبلاً Next هدر `Cache-Control` خودش (`s-maxage=31536000, stale-while-revalidate`) رو جای هدر `headers()` می‌ذاشت. حالا همون هدری که در config نوشته شده (`public, max-age=86400, s-maxage=31536000, stale-while-revalidate=604800`، DR-13) واقعاً فرستاده می‌شه.
- صفحه‌های 404: `Cache-Control` حالا `private, no-cache, no-store, …` هست (قبلاً بدون `private`). قبلاً هم `no-store` بود، پس CDN کش نمی‌کرد و فرقی نداره.
- HTML صفحه‌های استاتیک (مثل `/rate-us/`) دیگه `crossorigin=""` روی تگ‌های script/link نداره. حالا مثل صفحه‌های SSR شده. همه same-origin هستن، پس اثری نداره.
- redirectها، rewriteها، `robots.txt`، favicon، `sitemap-areas.xml` و `/_next/image`: status و بدنه یکی.

### اندازه‌گیری در مرورگر (Chromium headless، موبایل 390px، build production، ۳ بار به نوبت)

| صفحه | JS پارس‌شده | JS اجراشده | فراخوانی تابع تا `afterHydrate` + ۵s (۳ بار) |
|---|---|---|---|
| `/` قبل | 2610KB | 767KB | 236158، 236076، 244073 |
| `/` بعد | **2593KB** | **765KB** | 236034، 237711، 230273 |
| `/apphome/` قبل | 2610KB | 756KB | 217702، 223679، 207061 |
| `/apphome/` بعد | **2594KB** | **754KB** | 216053، 231491، 231067 |

تعداد فراخوانی‌ها در محدوده‌ی نویز اجراهاست (±۱۰٪). یعنی ارتقا اجرای کد رو نه کندتر کرد نه سریع‌تر؛ سودش امنیت و رفع باگه، نه سرعت.

- **خطای hydration در لود:** `/` و `/apphome/` هر دو ۰ (۲ بار).
- **۸ تست کلیک** (جستجو: تپ، تایپ، Enter → `/s`؛ برگشت؛ دیالوگ شهر؛ ورود؛ منو؛ جستجوی apphome): ۸/۸ در هر دو. React #418 در فلو کلیک در هر دو نسخه بین ۰ تا ۳۸ بار بود (همون نویز main) و نوع خطای جدیدی دیده نشد.
- **پیکسل:** `/` و `/apphome/` در 390 و 1280px، قبل و بعد بایت‌به‌بایت یکسان.

### تست‌ها
`tsc`: ‏۵۰۷ خطا قبل و ۵۰۷ بعد، لیست‌ها یکی. Jest: ‏`lodashModularImports.test.ts`، `scripts/*.test.mjs`، و ۷۲ suite که `next/router|link|dynamic|head|image|script` یا `next.config` رو import می‌کنن: همه سبز، جز `AppointmentSms` (روی base هم fail می‌شه). `landingRows` و `productCardPresence` یه بار زیر بار fail شدن ولی جداگونه روی هر دو نسخه ۲ از ۲ سبز بودن.

## ۳.۳۰ صفحهٔ اصلی سبک (lean home) برای بازدید معمولی مرورگر (2026-11-19)

**تصمیم مالک:** صفحهٔ اصلی واقعی (`/`) همون اسپایک `/lab-home` بشه، بدون هیچ تغییر دیدنی یا رفتاری، فقط سریع‌تر. بدون فلگ GrowthBook.

**الان:** `getServerSideProps` ‏`/` همون قراردادِ قبل رو داره (هدر `Cache-Control: public, s-maxage=3600`، `withCSR`، `withServerUtils`، همون فلگ‌ها، همون `<head>` و JSON-LD از `HomeSeo`) و فقط یه `lean: true` اضافه می‌کنه وقتی بازدید «معمولی» باشه. `_app` برای صفحه‌ای که `Component.lean(pageProps)` بگه بله، فقط خود صفحه رو رندر می‌کنه (بدون درخت providerهای سراسری)؛ بقیه‌ی صفحه‌ها مثل قبل `FullApp` می‌گیرن.

- **ثابت، هیچ‌وقت hydrate نمی‌شن** (HTML سرور، کدشون به مرورگر نمی‌رسه — `labHome/server/renderStatic.tsx`): لوگو، میان‌برها، بنر اپ، خط SEO.
- **باکس جستجو:** island خود صفحه، بلافاصله hydrate می‌شه (`labHome/searchIsland.tsx`، کار ایجنت دیگه).
- **islandهای تأخیری** (`labHome/islands/`): روی سرور داخل درخت خود صفحه رندر می‌شن (همون markup صفحه‌ی کامل)، کدشون chunk جداست و فقط وقتی «دروازه»‌شون باز شد درخواست می‌شه: بعد از idle، یا با اولین لمس/hover/focus روی خودشون. تا اون موقع React همون HTML سرور رو نگه می‌داره (Suspense dehydrated) و بعد سرجاش hydrate می‌کنه. کلیکی که قبل از رسیدن کد بخوره رو React 18 دور می‌ریزه؛ اسکریپت inline ‏`ISLAND_CAPTURE_JS` اون رو در فاز capture می‌گیره، island رو باز می‌کنه و بعد از hydrate روی **همون گره‌ی DOM** دوباره `click()` می‌کنه. لینک‌ها (`<a href>`) دست نمی‌خورن. islandها `memo`ان چون boundaryِ dehydrateای که قبل از رسیدن کدش آپدیت بگیره رو React دور می‌ریزه و client-render می‌کنه.
  - `session-header`: همون `Header` (پروفایل/«ورود»، زنگ اعلان، همبرگر، مگامنو و زیرمنوها) داخل همون providerهای `_app` (GrowthBook، `Provider` = react-query + مودال ورود + `EntryPoint`/getMe + app bridge + Google One Tap + toast، Plasmic global contexts = auth و exposureهای GrowthBook) به‌علاوه‌ی کار هر صفحه‌ی `_app` که حالا در `layouts/appGlobals.tsx` مشترکه (لود GrowthBook، RUM الاستیک، attribution، GTM ← Clarity/GA، push، ارتقای توکن، شیت پرداخت معوق، اسکریپت‌های routed، Plus SDK، `NavigationPerf`).
  - `location` (Plasmic `LocationSelectionScript`)، `recent` (جستجوهای اخیر Plasmic + ورودی سازمانی برای کاربر واردشده؛ کلیک روی جستجوی اخیر از طریق `userSearchValue` در store جستجو به باکس می‌رسه)، `health` (دکمه‌ی دستیارهای سلامتی، فقط وقتی فلگ `home-page::health-assistants-button` روی سرور روشن باشه)، `consult` (`OnlineVisitPromote`)، `footer` (آکاردئون موبایل)، `bottom-nav`.
  - هر island قبل از اولین رندر، کامپوننت‌های `next/dynamic` داخلش رو `preload` می‌کنه (`utils/preloadDynamic.ts`): next/dynamic در اولین رندر حتی با ماژول حاضر `null` می‌کشه و این برای HTMLی که بعداً hydrate می‌شه mismatch بود. chunkهاشون هم عمداً در اسکریپت‌های اول صفحه نیستن (LoadableContext روی سرور گزارش نمی‌شه).
- **در idle:** رویداد Splunk ‏`home-page-load` (همون group/type/payload)، `router.prefetch('/s/[[...params]]')`، `warmAppShell`، و لود+اجرای chunk ‏`fullApp` تا رفتن به `/s` منتظرش نمونه.

**کی صفحه‌ی کامل (همون صفحه‌ی امروز)؟**
- سرور (`labHome/leanEligibility.ts`): زبان غیر از `fa` (‏`/en`)؛ هر سایت همکار یا هر `theme-config:<host>`ی که چیزی از قسمت‌های کشیده‌شده رو عوض کنه (فقط کلیدهای `oauth` و `shortcuts` با `homePageShortcuts` خاموش مجازن — `www.paziresh24.com` همینه)؛ `?partner:title=`؛ فلگ `search_plasmic_online_visit` روشن. ناوبری client-side به `/` هم همیشه کامله (`withCSR` ‏`{}` برمی‌گردونه).
- کلاینت، `requestFullPage()` (`layouts/leanPage.ts`): کد کامل اول لود می‌شه، بعد `_app` همون صفحه رو کامل رندر می‌کنه (بدون فریم خالی). موقع بوت (`handOverAtBoot.ts`): دستگاه پزشک (`data-doctor-device`؛ پزشک موبایل از قبل با اسکریپت `_document` به `/_/` رفته)، شل اپ جدید، web view اپ، PWA نصب‌شده. بعد از getMe (`handOver.tsx`): دقیقاً وقتی صفحه‌ی امروز چیزی غیر از بدنه‌ی بیمار می‌کشید — `DoctorViewSwitcher` (`useDoctorViewSwapActive`/`useIsNewDoctorLauncherLoading`)، لودینگ ریدایرکت پزشک، یا هر هویت پزشک واردشده.
- صفحه‌ی کامل حالا `modules/home/views/fullHome.tsx`ه (همون `Home` + layout قبلی، پشت `next/dynamic`)؛ `fullApp` با شروع ناوبری به `/` chunkش رو موازی با chunk صفحه می‌گیره (`homeRouteWarmup.tsx`).

**chunk ‏`app-shell` (next.config):** از وقتی `fullApp` یه chunk async ‏`_app` شد، صفحه‌ها (که فقط chunkهای initial ‏`_app` رو می‌شناسن) هر ماژولی که با `fullApp` مشترک داشتن رو دوباره در chunkهای خودشون می‌آوردن: در اسپایک `/s` ‏+۱۶۱KB، `/dr` ‏+۱۱۸KB، `/apphome` ‏+۹۲KB خام. گروه `appShell` ماژول‌هایی که هم در chunk خود `full-app` هستن و هم در chunk initial یه صفحه رو در یه chunk می‌ذاره (بالاتر از `commons`، با `enforce` چون `/s` و `/dr` به `maxInitialRequests` می‌رسن). صفحه‌ی lean و islandهاش بیرون می‌مونن. فقط chunk خود `full-app`، نه chunkهای lazy زیرش: با اون‌ها (هدر، مودال ورود…) نصف اپ توی یه chunk ‏1.6MB جمع می‌شد و همه‌ی صفحه‌ها بیشتر دانلود می‌کردن (امتحان شد و برگشت).

| JS خام که HTML درخواست می‌کنه | فعلی (4512) | اسپایک | الان |
|---|---|---|---|
| `/` | 2054KB (58 فایل) | – | **631KB (14 فایل، با island جستجو)** |
| `/s/tehran/cardiovascular/` | 2433KB | 2594KB | 2501KB (+۶۸) |
| `/dr/<slug>` | 2363KB | 2481KB | 2393KB (+۳۰) |
| `/apphome` | 2073KB | 2165KB | 2090KB (+۱۷) |
| `/booking/<slug>` | 2026KB | – | 2082KB (+۵۶) |

باقی‌مونده‌ی چند ده KB، ماژول‌هاییه که بین chunkهای lazy زیر `fullApp` و صفحه‌ها مشترکن (قبلاً در initial ‏`_app` بودن).

**باگ پیداشده در اسپایک:** مودال ورودِ lazy (`used`) وقتی برای اولین بار باز می‌شد، روی mount با effect ‏`pathname` خودش رو می‌بست — روی همه‌ی صفحه‌ها، نه فقط خانه. درست شد (`views/loginModal.tsx`).

**گارد lint:** `no-restricted-imports` هر import از `src/pages/_app` رو خطا می‌کنه (اسپایک سه import ساکت `undefined` داشت). specهایی که `_app` رو mock می‌کردن حالا `@/common/growthbook/client` رو mock می‌کنن.

**اندازه‌گیری:** پایین‌تر (جدول) — build production، Chromium sandbox، 390px@2x، CPU ×4، ۱۰۰ms / 1.2MB/s، سه اجرای یک‌درمیان در برابر build فعلی (`perf-search-native`، پورت 4512).

**جعبه‌ی جستجوی سبک (island نازک، کار `sanij/thinisle`):** کامیت‌های `59524b424..d4503332d` اینجا cherry-pick شدن. island جستجو با `next/dynamic` (SSR) لود می‌شه تا chunkهاش (`lean-search`، حدود ۵۴KB خام) جزو اسکریپت‌های HTML باشن و با خود صفحه hydrate بشه — تنها استثنای قاعده‌ی «chunk island در اسکریپت‌های اول نیست». ماژول‌های `lean-search` و هرچی زیرشه هیچ‌وقت به `app-shell` نمی‌رن (next.config)، وگرنه `app-shell` ‏(۳۲۵KB) جزو JS اول خانه می‌شد (۵۷۶←۹۵۲KB؛ دیده و درست شد).

**خانه ← `/s` بعد از lean:** اولین ناوبری، درخت `fullApp` رو برای اولین بار mount می‌کنه. سه چیز اون mount رو از صفحه‌ی فعلی سنگین‌تر می‌کرد و درست شد:
- `Provider` یه QueryClient تازه می‌ساخت: حالا در مرورگر یکی برای هر بار لود صفحه (`layouts/appQueryClient.ts`)؛ islandهای خانه و `fullApp` همون رو می‌گیرن.
- `EntryPoint` دوباره getMe می‌زد و یه چرخه‌ی `pending` وسط رندر `/s` می‌انداخت: حالا یه بار برای هر لود صفحه.
- RUM انتقال صفحه، fade، prefetch داده و route changeهای Elastic با unmount شدن island وسط همون ناوبری قطع می‌شدن (همون انتقال گم می‌شد): `useSharedEffect` (یکی برای هر لود صفحه، تحویل بدون توقف در همون commit).

با این‌ها (build قبل از island نازک، ۷ اجرا): URL ‏4553 در برابر 4651، اولین کارت 14123 در برابر 14446 — برابر یا بهتر.

**کد `fullApp` و `/s` زودتر** (سه نسخه build و اندازه‌گیری شد):
- chunkهای `fullApp` با `webpackPrefetch` (‏`leanPage.ts`) از اول با کمترین اولویت دانلود می‌شن (`<link rel=prefetch>`، جلوی درخواست‌های خود صفحه رو نمی‌گیرن) ولی اجرا نمی‌شن؛ chunkهای `/s` بعد از island هدر prefetch می‌شن.
- **اجرا** (`warmSearchRoute` در `leanHome.tsx`: ‏`loadFullApp` + ‏`router.prefetch(..., { priority: true })` که ماژول صفحه رو هم اجرا می‌کنه): با اولین لمس/focus/کلید روی جعبه‌ی جستجو، وگرنه بعد از islandها در idle.
- امتحان‌شده و کنار گذاشته: گرفتن و اجرای همه‌چیز بلافاصله بعد از island هدر با اولویت عادی ← ورود ۰.۸ ثانیه کندتر از فعلی و پنل ۳ ثانیه دیرتر؛ اجرا با اولین کلید تایپ‌شده (نه لمس) ← Enter ← `/s` حدود ۲.۵ ثانیه کندتر از فعلی (کد هنوز در حال اجرا بود).
- هزینه: JS که تا ۶ ثانیه بعد از load دانلود می‌شه حالا هم‌اندازه‌ی فعلیه (۲۴۳۹ در برابر ۲۴۳۱KB، با کمترین اولویت)؛ JS اولیه‌ی HTML همون ۶۳۱KB.

**اندازه‌گیری نهایی** (build ‏`HEAD`؛ میانه‌ی ۳ اجرای یک‌درمیان، Enter ۵ اجرا، ناوبری‌ها ۷ و ۵ اجرا)، میلی‌ثانیه از شروع ناوبری:

| | فعلی (4512) | lean (4532) |
|---|---|---|
| JS خامی که HTML درخواست می‌کنه | 2054KB (58 فایل) | **631KB (14 فایل)** |
| JS دانلودشده تا ۶ ثانیه بعد از load | 2431KB | 2439KB (fullApp با کمترین اولویت) |
| FCP | 1648 | 1416 |
| تعاملی (hydrate صفحه) | 6216 | **3016** |
| باکس جستجو با tap باز می‌شه | 9309 | **1785** |
| پنل پیشنهاد دیده می‌شه | 10487 | **7079** |
| ردیف‌های پیشنهاد (بدون تایپ، `rows.js`) | 11807 | **10910** |
| Enter ← URL ‏`/s` (فاصله از Enter) | 1981 | **918** |
| Enter ← URL ‏`/s` (زمان مطلق) | 14345 | **9122** |
| دکمه‌ی «ورود» کار می‌کنه / مودال دیده می‌شه | 12314 / 13857 | **9293 / 10952** |
| خانه ← `/s` ۱۲ ثانیه بعد از load (۷ اجرا): URL / اولین کارت | 4580 / 14302 | 4858 / 14370 |
| خانه ← `/s` در ثانیه‌ی ۱۷.۵ (۵ اجرا): URL / اولین کارت | 3919 / 12743 | 4645 / 14203 ⚠️ |

عددها پرنوسانن (CPU مشترک سرور؛ کارت lean در ثانیه‌ی ۱۷.۵ بین ۱۲.۳ و ۱۶.۰ ثانیه).
- **ناوبری بدون لمس جعبه** (مثلاً میان‌بر یا لینک): کد آماده‌ست؛ چیزی که مونده mount اول درخت `fullApp` (providerها، هدر) سر همون ناوبریه که در صفحه‌ی فعلی از قبل mount شده: URL حدود ۰.۳ تا ۰.۷ ثانیه و اولین کارت ۰ تا ۱.۵ ثانیه کندتر. تنها راه باقی‌مونده، تحویل خانه به `fullApp` در idle (رندر کامل خانه، همون هزینه‌ای که lean حذف کرده) یا mount از پیش providerهاست؛ انجام نشده.
- **ردیف‌ها دیرتر از پنل:** بخش پیشنهاد با providerهای واقعی بعد از باز شدن پنل لود می‌شه و اجرای `fullApp` با لمس جعبه هم‌زمانه، پس ردیف‌ها حدود ۴ تا ۵ ثانیه بعد از پنل میان (فعلی حدود ۰.۵ ثانیه)، ولی در زمان مطلق هنوز زودتر از فعلی. «rows: null» در اندازه‌گیری island نازک همینه: Enter قبل از رسیدن ردیف‌ها. باگ نیست: تایپ ردیف‌ها رو نشون می‌ده (تست کلیک).

**برابری رویدادها** (`lean/parity.js`، ۲۵ ثانیه، ناشناس موبایل): همون رویدادهای آماری (Splunk ‏`home-page-load`، GTM/dataLayer، Clarity، Plus SDK، RUM، getMe، megaMenu، GrowthBook). فرق‌ها: `home-page-load` در lean ‏`terminal_id` هم داره؛ `setTerminal` یه بار به‌جای دو بار؛ `seapi/v1/search/ir` و `getbaseinfo` در lean تا اولین تماس با جعبه‌ی جستجو زده نمی‌شن (درخواست داده‌ی جعبه‌ی جستجوست، رویداد آماری نیست؛ طراحی island نازک).

**کلیک‌ها** (`clicks.js`): tap جستجو، تایپ و ردیف‌ها، Enter ← `/s`، back، دیالوگ شهر، ورود (مودال)، همبرگر، جستجوی `/apphome` — هر ۸ مورد روی هر دو OK. مگامنو دسکتاپ (کلیک زود، replay) OK، زیرمنو با hover ‏۵۳←۵۳ لینک، آکاردئون فوتر موبایل ۰←۱۱. خطای hydration: `/`، `/dr`، `/apphome`، `/booking` صفر؛ `/s` همون خطاهای 418/423/425 فعلی (هر دو یکسان).

**تست:** پیکسل `/` ناشناس 390@2x و 1280 در برابر 4512: **۰ پیکسل تفاوت**. خطای hydration روی `/`: ۰. tsc: ۵۰۷ خطا، برابر پایه. jest: ۲۲ suite / ۱۵۸ تست (همراه specهای parity جعبه‌ی جستجو). specها: `labHome/__tests__/` (قواعد صلاحیت، hand-over با getMe ماک، island + replay کلیک)، `layouts/leanPage.spec.tsx`.

**هنوز روی حساب واقعی تست نشده** (بدون حساب در sandbox): کاربر واردشده (آواتار/منو/زنگ اعلان/شیت پرداخت معوق/ورودی سازمانی)، پزشک دسکتاپ (hand-over و `DoctorViewSwitcher`)، پزشک موبایل بدون فلگ دستگاه، نمای بیمارِ پزشک، اپ اندروید (web view/شل جدید) و PWA نصب‌شده.

## ۳.۳۱ CPU صفحهٔ اصلی سبک: GTM و GrowthBook از بوت بیرون (2026-11-24)

**هدف (مالک):** کار main-thread صفحهٔ `/` (ناشناس، موبایل) در ثانیه‌های اول کم بشه، بدون تغییر دیدنی یا رفتاری و بدون از دست رفتن داده‌ی آماری.

**تغییرها:**
- **GTM (و Metrika که هم‌دروازه‌ست):** روی صفحهٔ سبک دیگه در idle بعد از island هدر لود نمی‌شه؛ صبر می‌کنه تا کار بوت تموم بشه (همه‌ی islandها hydrate شدن و کد `/s` گرم شد، حداکثر ۶ ثانیه انتظار برای دانلودش) **یا** اولین تعامل (لمس، کلید، اسکرول) و بعدش یه لحظه‌ی idle — هر کدوم زودتر (`labHome/bootSettled.ts`، گزینه‌ی `gtmGate` در `appGlobals.tsx`). همون container، همون اسنیپت و همون ترتیب؛ اپ هیچ‌جا `dataLayer.push` مستقیم نداره، پس رویدادی صف نمی‌شه که گم بشه. صفحه‌های دیگه (fullApp) دست نخوردن.
- **GrowthBook:** `leanBoot` دیگه موقع بوت GrowthBook رو شروع نمی‌کنه. فلگ‌های خود صفحه از سرور میان؛ اولین کد کلاینتی که فلگ می‌خونه island هدره و GrowthBook با لود chunk همون island شروع می‌شه (سازنده‌ی `growthbook/client.ts` خودش fetch رو شروع می‌کنه) و `appGlobals` مثل قبل `loadFeatures`/attributeها رو می‌زنه. جعبه‌ی جستجو فلگ نمی‌خونه (بلوک نتایج فوری fail-closed ه).

**یافته‌ها:**
- payload فلگ‌های GrowthBook **۱.۲MB** ه (۳۳۲ فلگ). دو فلگ `use-katibe-payment-for-earnest-factor` (۴۷۷KB) و `workhour-office-date-exception` (۳۰۸KB) دو سومشن (لیست‌های بلند شناسه). هر بار لود: parse پاسخ، `JSON.stringify` کل کش برای localStorage (‏`updatePersistentCache`، حدود ۱۴۰ms در ×4) و ارزیابی همه‌ی فلگ‌ها. کوچیک کردن این دو فلگ (مثلاً saved group سمت سرور) بزرگ‌ترین صرفه‌جویی واقعیِ باقی‌مونده‌ی GrowthBookه — کار کد نیست.
- خود `webpack.js` (self ‏`__webpack_require__`) عملاً هزینه‌ی کامپایل lazy کارخونه‌ی ماژول‌هاست که V8 به caller نسبت می‌ده. سهم بوت واقعی (تا hydrate جعبه‌ی جستجو، بدون Sentry) حدود ۱۸۰ms ه و بقیه مال island هدر، islandهای دیگه و گرم کردن `fullApp`/`/s` در idle ه.
- اولین استفاده از `Intl` حدود ۱۱۰ms (×4) هزینه داره، هر کی اول صداش کنه (قبلاً `leanBoot`، الان react-aria در island). حذفش نمی‌شه، فقط جابه‌جا می‌شه.
- hydrate بوت (صفحه + جعبه‌ی جستجو) حدود ۲۰۰ms ه؛ بقیه‌ی react-dom مال islandهای تأخیری و `fullApp` ه. Preact امتحان نشد: islandها به Suspense dehydrated و hydrate انتخابی React 18 تکیه دارن و Plasmic/react-aria/radix با compat تضمینی نیستن.
- **CPU کل ثابته:** کاری که از پنجره بیرون رفت (GTM) جاش رو زنجیره‌ی idle (گرم کردن `fullApp` و `/s`) زودتر پر می‌کنه؛ پس مجموع busy پنجره تقریباً همونه ولی کار شخص ثالث دیگه با اولین لمس‌ها رقابت نمی‌کنه و کد `/s` زودتر آماده‌ست. بزرگ‌ترین مصرف‌کننده‌ی باقی‌مونده Sentry Replay ه (~۱.۵ ثانیه، branch جدا).

**اندازه‌گیری** (build production، sandbox، 390px@2x، CPU ×4، میانه‌ی ۵ اجرای یک‌درمیان در برابر build ‏`main`، self time به ms؛ پنجره = تا FCP+5.86s، معادل ۶.۵ ثانیه‌ی سایت زنده):

| | main | این تغییر |
|---|---|---|
| gtm.js در پنجره | 399 | **0** |
| GTM / Clarity / Metrika (gtm+clarity+tag) در ۱۲ ثانیه | 950 | 905 (همون کار، دیرتر) |
| lib-growthbook در پنجره | 203 | 195 (حالا با island هدر، نه بوت) |
| chunk ‏leanBoot (Intl) | 121 | 1 |
| webpack.js / react-dom در پنجره | 450 / 310 | 583 / 364 (گرم کردن `/s` زودتر) |
| busy کل پنجره | 6220 | 6174 |
| جعبه‌ی جستجو hydrate شد | 2822 | 2687 |
| island هدر آماده | 4282 | 4494 |
| درخواست GrowthBook | 2704 | 3405 |
| درخواست gtm.js / Clarity | 4763 / 5810 | 6624 / 7607 |

**اثر روی آمار:** همون رویدادها و درخواست‌ها (`parity.js`، ۲۵ ثانیه: dataLayer ‏gtm.js/gtm.dom/gtm.load/scrollDepth، Clarity، Metrika، GA، Splunk ‏`home-page-load`، GrowthBook، Plus، megaMenu، setTerminal — همه برابر). فرقش زمانه: GTM حدود ۲ ثانیه دیرتر (در ×4) لود می‌شه، پس بازدیدی که قبل از اون و بدون هیچ لمس/اسکرولی بسته بشه، pageview ‏GA/Clarity/Metrika نمی‌فرسته (قبلاً هم بستن زیر حدود ۵ ثانیه همین بود؛ پنجره بزرگ‌تر شده). `gtm.start` همون لحظه‌ی تزریق اسنیپته، مثل قبل. Splunk و RUM الاستیک دست نخوردن.

**تست:** کلیک‌ها (۸ مورد) روی هر دو OK، پیکسل `/` موبایل و دسکتاپ **۰**، jest ‏labHome + leanPage (همراه `bootSettled.spec.ts`)، tsc ‏۵۱۲ خطا برابر پایه.

## ۴. نقشه‌ی راه (به ترتیب اولویت)

| # | کار | وضعیت | یادداشت |
|---|---|---|---|
| 1 | RUM جابه‌جایی (۳.۱) | ✅ ساخته شد، منتظر deploy | یه هفته داده جمع کن، بعد p75 موبایل رو اینجا بنویس |
| 2 | کش CSR و prefetch روی intent (۳.۲) | ✅ ساخته شد، منتظر deploy | سهم `data_source=cache` رو دنبال کن |
| 3 | فیدبک فوری: skeleton صفحه‌ی مقصد روی `routeChangeStart` | ✅ برای `/dr` / ⏳ بقیه | بخش ۳.۱۱: پروفایل تدریجی، هدر از کش سرچ در فریم اول. صفحه‌های دیگه هنوز فقط nprogress ۲ پیکسلی دارن |
| 4 | ✅ **profile رندر موبایل** | انجام شد | بخش ۳.۳. مقصرها: کارت‌های خارج از صفحه، Dialogهای بسته، nprogress، و CSS سراسری |
| 4.1 | nprogress بدون reflow اجباری | ✅ branch `perf/mobile-render` | بخش ۳.۴. پاک کردن پکیج `nprogress` مونده |
| 4.2 | رندر تدریجی کارت‌های سرچ | ✅ branch `perf/mobile-render` | بخش ۳.۴. قدم بعدی احتمالی: `content-visibility: auto` برای کارت‌های بیرون از صفحه |
| 4.3 | Dialog تنبل: تا اولین باز شدن فقط trigger رندر بشه (توی `.plasmic/Dialog.tsx`) | ✅ | بخش ۳.۸. markup trigger قبل و بعد یکسان؛ سرچ ← سرچ روی ×4 حدود ۲ تا ۳ برابر سریع‌تر |
| 4.4 | CSS پروژه‌های Plasmic فقط در صفحه‌هایی که لازم دارن، نه global در `_app` | ✅ | ۳.۹ (`commons`)، ۳.۱۰ (Fragment)، ۳.۱۱ (`_app` ‏۳۷۸←۱۷۲KB)، ۳.۱۲ (resetهای تکراری)، ۳.۱۳ (Tailwind: جای کار نداره). بزرگ‌ترین باقی‌مونده CSS خود کارت‌های سرچه (واریانت‌های Plasmic) |
| 4.4.1 | map فلگ‌های GrowthBook بدون O(n²) | ✅ | بخش ۳.۷. سرچ ← سرچ غیر shallow پروفایل شد؛ نصف زمان style/layout native ه، پس 4.4 اولویت بعدیه |
| 4.5 | profile سرچ ← پروفایل (حدود ۱.۵ ثانیه در ×4) | ⏳ | بخش ۳.۱۶: commit پروفایل روی ×4 حدود ۲ ثانیه بعد از tap ه و بعدش هم long taskهای سنگین داره. درخواست‌های کارت نوبت‌دهی حالا از tap شروع می‌شن. قدم بعدی: پروفایل CPU خود رندر پروفایل |
| 5 | حذف `middleware.ts` بی‌اثر | ✅ | حذف شد، ولی **اثر پرفورمنسی نداشت**: فایل در ریشه بود و Next با `src/pages` فقط `src/middleware.ts` رو اجرا می‌کنه، پس هیچ‌وقت اجرا نشده بود (بخش ۲) |
| 6 | کندن وابستگی به `publicRuntimeConfig` و حذف GSSP از صفحه‌های غیر-SEO | ⏳ بزرگ | مثلاً یه `config.js` که موقع بالا اومدن کانتینر از env ساخته می‌شه. بعدش `dashboard/*`، `patient/*`، `booking`، `factor`، `login`، `receipt` static می‌شن و روی ناوبری اصلاً سرور نمی‌رن. SSR فقط برای `/dr`، `/s`، `/center` و `/` می‌مونه |
| 7 | `withServerUtils` روی ناوبری کلاینت: GrowthBook برای هر درخواست | ⏳ | برای صفحه‌های بدون `withCSR` (بخش ۲، استثناها) |

---

## ۵. تله‌ها و درس‌ها

- **URL درخواست data پیشوند locale داره:** `/_next/data/<id>/fa/…json`. بدون `/fa`، 404.
- **`trailingSlash: true`** هست، ولی مسیر data اسلش آخر نداره (`/s/tehran/` تبدیل می‌شه به `/s/tehran.json?params=tehran`).
- **صفحه‌ی بدون data-fetching یعنی `publicRuntimeConfig` خالی.** هر صفحه‌ی جدید یا GSSP می‌خواد یا باید مطمئن باشی به runtime config وابسته نیست (`src/pages/yara/index.tsx`).
- **Next اگه `Cache-Control` رو خودت توی GSSP ست کنی، بهش احترام می‌ذاره**، وگرنه `private, no-store` می‌ذاره. CDN (ArvanCloud) هم `s-maxage` رو رعایت می‌کنه (`X-Cache: HIT` دیده شده).
- **`getEntriesByType('resource')` توی سشن طولانی دروغ می‌گه** (بافرش پر می‌شه). از `PerformanceObserver` استفاده کن.
- اندازه‌گیری روی دسکتاپ فقط **نسبت** رو درست نشون می‌ده، نه عدد واقعی کاربر رو. دسکتاپ «۳۰۰ms» نشون داد؛ موبایل ×4 می‌شه «۵ ثانیه».
- **Playwright: `context.route()` کش HTTP رو خاموش می‌کنه.** اگه برای بلاک کردن Splunk از `route` استفاده کنی، همه‌ی درخواست‌ها «از شبکه» دیده می‌شن و فکر می‌کنی کش کار نمی‌کنه. به‌جاش `fetch` رو با `addInitScript` stub کن.

---

## ۶. تاریخچه

| تاریخ | چی | کجا |
|---|---|---|
| 2026-09-27 | اسپلش وب برای باز شدن اپ اندروید: فقط روی `/apphome?application=true`، `_document` یک اسپلش با تصویر inline (~۱۶KB) رندر می‌کند تا صفحه‌ی سفید بعد از اسپلش native پر شود؛ با رسیدن chunk محتوای خانه محو می‌شود (سقف ۶ ثانیه). بقیه‌ی صفحه‌ها بایتی اضافه نمی‌گیرند. | branch `feat/app-splash`، `src/common/utils/appSplash.ts` |
| 2026-09-27 | launch shell اپ اندروید: Chrome 153 تحویل اسپلش TWA را رد می‌کند (`Failed to transfer splash image`)، پس پنجره‌ی Chrome تا رسیدن HTML سفید بود. `public/app-launch-sw.js` (scope `/apphome/`، فقط ناوبری `?application=true`) از باز شدن دوم به بعد یک shell کوچک اسپلش را از روی گوشی می‌دهد که فوراً `location.replace` همان URL را می‌زند؛ ناوبری دوم intercept نمی‌شود، پس HTML واقعی همیشه از شبکه است و فقط shell کش می‌شود (هر launch در پس‌زمینه تازه می‌شود). `document.referrer` اصلی (`android-app://…`) با اسکریپت اولِ head برگردانده می‌شود تا آمار عوض نشود. گوشی پزشک‌ها (doctor-shell-sw) مستثنی‌اند. اندازه‌گیری روی گوشی (build production): نبودِ لوگو در cold start ‏~۶۰۰ms → ~۲۷۰ms (باقی‌مانده انیمیشن ورود پنجره‌ی Chrome است)؛ وقتی Chrome باز است صفر. | branch `feat/app-splash`، `src/common/utils/appLaunchShell.ts` |
| 2026-09-27 | هم‌ترازی اسپلش وب با اسپلش native: اسپلش native (edge-to-edge) وسط کل صفحه است ولی viewport زیر status bar شروع می‌شود، پس لوگوی وب ~۹dp پایین‌تر بود و در hand-off می‌پرید. `APP_SPLASH_ALIGN_JS` با `screen.availTop` جابه‌جایی دقیق را حساب می‌کند (در SSR و shell). اندازه‌گیری: اختلاف ۲۴px → ۲-۴px. همراه با تغییر اپ اندروید (fade با تأخیر به‌جای slide؛ labs/paziresh24-twa) لوگو در hand-off کاملاً ثابت می‌ماند. | branch `feat/app-splash`، `src/common/utils/appSplash.ts` |
| 2026-09-27 | پایان اسپلش اپ «پرواز» می‌کند: شش‌ضلعی اسپلش (همان artwork لوگوی هدر) با یک حرکت ۳۲۰ms روی لوگوی هدر خانه (`[data-app-splash-target]`) می‌نشیند، متن و پس‌زمینه محو می‌شوند و پرچم بعد از نشستن ظاهر می‌شود؛ منتظر ثابت شدن لوگو و `document.fonts` می‌ماند (سقف ۱.۵s، بعد fade ساده). نسخهٔ پرنده با `mix-blend-mode:multiply` از `body` کشیده می‌شود چون PNG پس‌زمینهٔ سفید دارد. هم‌ترازی عمودی به `<head>` (متغیر CSS) منتقل شد چون اسکریپت بعد از `<img>` گاهی فریم اول را از دست می‌داد. بدون اثر روی زمان لود. | branch `feat/app-splash`، `src/common/utils/appSplash.ts` |
| 2026-10-13 | وضعیت نهایی اسپلش اپ: اسپلش native فقط شش‌ضلعی لوگو؛ اسپلش وب از همان نقطه شروع می‌شود (اپ ارتفاع status bar را با `stop` می‌فرستد و لوگو در `screen.height/2 − stop` می‌نشیند)، شش‌ضلعی کوچک و به راست می‌رود، «پذیرش۲۴» با IRANSans می‌آید، لودر سه‌نقطه خاکستری پایین، سپس fade. **فقط برای `version_code >= 9100`** (`APP_SPLASH_MIN_VERSION_CODE`؛ هم SSR هم `app-launch-sw.js` و ثبت آن) چون نسخه‌های قدیمی اسپلش native دیگری دارند. پارامترهای `version_code/version_name/download_source/platform` در آدرس شروع اپ برگشت. محدودیت‌ها و اندازه‌گیری سیاهی Chrome در `labs/paziresh24-twa/README.md` بخش Splash. | branch `feat/app-splash`، `src/common/utils/appSplash.ts` |
| 2026-10-13 | نوار پایین شناور اپ جدید (`version_code >= 9100`): **یک نوار ثابت در `_app`** بیرون از layoutها (`floatingBottomNavigation.tsx`)؛ layoutها فقط درخواست می‌دهند (`BottomNavigationSlot`، نسخهٔ پنهان keep-alive درخواست نمی‌دهد). نوار نه با تعویض صفحه remount می‌شود نه در View Transition محو (`view-transition-name: bottom-nav`)، پس لغزیدن انتخاب در همهٔ مسیرها اجرا می‌شود. تشخیص اپ با اسکریپت inline در `<head>` (`newAppShell.ts`) قبل از اولین paint تا نوار قدیمی SSR چشمک نزند. سایت و اپ قدیمی بدون تغییر (همان نوار per-page). | branch `feat/app-floating-bottom-nav` |
| 2026-09-26 | تشخیص (بخش ۲)، RUM جابه‌جایی، کش CSR، کش پوسته‌ی پروفایل، prefetch روی intent | branch `perf/route-transitions`، MR !352 |
| 2026-09-26 | profile موبایل (۳.۳)، رندر تدریجی کارت‌ها و نوار پیشرفت بدون reflow (۳.۴) | branch `perf/mobile-render` |
| 2026-09-27 | keep-alive با برابری کامل رویدادهای آماری، content-visibility، پایدارسازی GrowthBook، استفاده‌ی دوباره از element؛ اصلاح انتساب داده در RUM (۳.۵) | branch `perf/mobile-render` |
| 2026-09-28 | پروفایل تدریجی بدون اسپینر (۳.۱۱)، بدون فلگ؛ اصلاح page view صفر/تکراری روی مسیر تدریجی | branch `perf/mobile-render` |
| 2026-09-29 | سرچ ← سرچ: commit اول لیست قبلی رو رندر نمی‌کنه (۳.۱۴) | branch `perf/search-state-derive-on-path-change` |
| 2026-09-29 | باکس جستجو فقط با تغییر متن یا شهر remount می‌شه (۳.۱۵) | branch `perf/search-state-derive-on-path-change` |
| 2026-09-29 | درخواست‌های کارت نوبت‌دهی از لحظه‌ی tap؛ رونمایی نهایی (رفع پرش کارت و `gate_evaluated` تکراری)؛ prefetch با مکث رد شد (۳.۱۶) | branch `perf/booking-prefetch-on-tap` |
| 2026-09-30 | درخشش skeletonها با `transform` روی compositor؛ Paint کمتر، ظاهر یکسان (۳.۱۷) | branch `perf/skeleton-shimmer-compositor` |
| 2026-09-30 | شروع درخواست‌های کارت نوبت‌دهی با مکث ۱ ثانیه‌ای روی کارت سرچ، فقط موبایل، سقف ۶، نه روی Save-Data/2G (۳.۱۸) | branch `perf/booking-prefetch-on-dwell` |
| 2026-09-30 | کارت نوبت‌دهی واقعی در پیش‌نمایش، و رفع همه‌ی پرش‌های کارت بعد از ورود از سرچ (۳.۱۹) | branch `perf/booking-prefetch-on-dwell` |
| 2026-09-30 | محو شدن نرم در جابه‌جایی همه‌ی صفحه‌ها در موبایل: پیش‌نمایش سرچ ← پروفایل fade-in، بقیه View Transition از `beforeHistoryChange` (۳.۲۰) | branch `feat/search-profile-fade` |
| 2026-09-30 | خانه ← سرچ: اولین رندر در جای نهایی، CLS ‏۰.۷۷ ← ۰ (`preloadable`، نگه‌داشتن skeleton تا کد، بنر همراه لیست) (۳.۲۱) | branch `perf/search-first-render-cls` |
| 2026-11-23 | RUM: رویدادِ `CLS` حالا می‌گوید کدام المان پرید (`shift_node`)، چه چیزی درست بالایش بود که معمولاً علت است (`shift_before`)، چند پیکسل جابه‌جا شد (`shift_dy`) و چقدر بعد از آخرین لمس (`shift_since_input_ms`). این اطلاعات لحظهٔ پرش خوانده می‌شود، نه موقعِ گزارش، و فقط از نام‌های پایدار می‌آید؛ متن، آدرس، query و عدد ندارد. `largestShiftTarget`ِ Next ۸۵٪ موارد فقط ریشهٔ Plasmicِ صفحه یا رشتهٔ خالی بود. | MR !1107، `src/common/services/rum/layoutShiftSource.ts` |
| قبل‌تر | DR-08: RUM برای Core Web Vitals صفحه‌های سرچ، lazy کردن firebase و GTM | `src/common/services/rum/webVitals.ts`، `_app.tsx` |


### سنجش آماده‌شدن پروفایل — 2026-10-03 (منتشر نشده)

پیش‌نمایش موبایل فقط با تغییر دادهٔ centers/online/waiting همان پزشک و شریک، وضعیت دسترسی سامان و آماده‌شدن کد کارت دوباره ساخته می‌شود. تغییر وضعیت درخواست یا دادهٔ نامرتبط سربرگ و کارت را دوباره نمی‌سازد. سربرگ ثابت memo شده؛ ظاهر، prefetch و کارت واقعی حفظ شده‌اند. شکست دانلود کد باعث تکرار رندر نمی‌شود.

رویداد جدید `profile_readiness` در همان نمونهٔ ۲۵٪ RUM، با `transition_id` به `route_transition` متصل است. `profile_content_ready` آماده‌شدن سربرگ واقعی و `booking_cta_ready` وجود دکمهٔ واقعی و فعال نوبت‌دهی را می‌سنجند؛ دکمهٔ اسکرول، پیش‌نمایش، اسکلتون، لودر و CTA غیرفعال حساب نمی‌شوند. دو frame فرصت paint می‌دهند، تضمین paint نیستند. زمان از routeChangeStart است، نه tap؛ آماده‌شدن دکمه به معنی پایان همهٔ محتوای تدریجی نیست.

slug فقط برای تطبیق DOM محلی استفاده می‌شود؛ رویداد نام، مسیر واقعی، query و شناسهٔ بیمار ندارد. ناوبری لغوشده/جایگزین متوقف می‌شود؛ ورود مستقیم SSR و shallow شامل نیستند. CTA خارج viewport وقتی با اسکرول قابل دسترسی باشد حساب می‌شود. پایش بعد ۳۰ ثانیه بی‌صدا متوقف می‌شود؛ پوشش milestone را نسبت به transitionهای پروفایل همین build بسنجید تا نبود رویداد با بهبود اشتباه نشود. درصد بهبود به مقایسهٔ RUM پس از انتشار نیاز دارد.

### یکسان‌سازی لودرها — 2026-10-01

لودرهای مستقل داشبورد، انتقال همدست، انتظار ثبت زمان نوبت و آیکون‌های قدیمی Plasmic به atom مشترک سه‌نقطه‌ای وصل شدند. حرکت نقطه‌ها با CSS و پشتیبانی از prefers-reduced-motion انجام می‌شود؛ اسکلتون‌های جاافتادهٔ کارت جستجو، امتیاز پروفایل و مسیر رشد از skeleton-shimmer موجود استفاده می‌کنند. اندازه و شکل جای‌نگهدارهای محتوا حفظ شده و زمان آغاز/پایان درخواست‌ها یا ناوبری تغییر نکرده است.

### 2026-10-13 — تنظیمات عمومی در ساخت صفحات استاتیک

ورود مستقیم `/_/` تنظیمات زمان اجرای GrowthBook را نداشت: Docker پیش از تزریق env کانتینر ساخته می‌شود و SSG مقدارهای خالی زمان ساخت را نگه می‌داشت. صفحه استاتیک حفظ شد؛ `npm run build` اکنون `scripts/build-with-public-config.mjs` را اجرا می‌کند تا متغیرهای تعریف‌شده در `publicRuntimeConfig` را پیش از ساخت در اختیار Next بگذارد.

CI از همان `.env.example` زمان اجرای تست با `PUBLIC_BUILD_ENV_FILE` استفاده می‌کند. منبع ترجیحی snapshot JSON با `PUBLIC_BUILD_CONFIG_FILE` است. در نبود آن، تنظیمات عمومی HTML صفحه ورود اپ از `PUBLIC_BUILD_CONFIG_URL` (پیش‌فرض: `https://www.paziresh24.com/apphome/`) با مهلت ۳۰ ثانیه خوانده می‌شود. برای محیط دیگر، منبع همان محیط یا snapshot آن را صریح بدهید. مقدار صریح env بر snapshot اولویت دارد. فقط نگاشت‌های publicRuntimeConfig وارد می‌شوند؛ serverRuntimeConfig و فیلدهای ناشناس وارد نمی‌شوند و مقدارها در لاگ یا فایل جدید نوشته نمی‌شوند. قطع منبع یا نبود تنظیمات ضروری، ساخت را متوقف می‌کند. snapshot فایل مسیر بازیابی در زمان قطع سایت است.

تنظیمات صفحات استاتیک از این پس در زمان ساخت ثابت می‌شوند؛ تغییرشان نیاز به rebuild دارد. SSR همچنان env زمان اجرا را می‌خواند. تست `ssr-critical-markup.spec.ts` برابری کلیدها و مقدارهای عمومی خانه پزشک با صفحه ورود اپ را می‌سنجد، بدون چاپ مقدارها. پوسته صفحه، SSG و مسیر بارگیری داده پزشک تغییر نکرده‌اند.
Docker برای snapshot JSON، فایل را داخل build context با ARG هم‌نام می‌گیرد. job انتشار با PUBLIC_BUILD_CONFIG_REVISION برابر CI_JOB_ID لایه ساخت را تازه می‌کند تا کش Docker تغییر تنظیمات بیرونی را پنهان نکند؛ کش وابستگی‌ها باقی می‌ماند. ساخت دستی با منبع بیرونی باید revision تازه یا --no-cache داشته باشد.

### 2026-11-23 — DR-56: صفحهٔ شهر وسطِ خواندن با لندینگ عوض نمی‌شود (MR !1106)

بازدیدِ اولِ صفحهٔ شهر روی گوشی در سایتِ زنده: کاربر فهرستِ قدیمی را می‌خواند و حدود ثانیهٔ ۱۹، بی هیچ لمسی، **کلِ صفحه با لندینگِ جدید عوض می‌شد**. یک layout shiftِ ۱٫۰ ثبت شد و CLSِ آن بازدید ۱٫۳۴ بود.

علت، به ترتیب:
- کوکیِ `terminal_id` را رویدادهای جستجو چند ثانیه بعد از بار شدنِ صفحه می‌سازند.
- کدِ لندینگ با `dynamic` بی SSR بار می‌شود و با هر بارِ دوبارهٔ جستجو دوباره تصمیم می‌گیرد.
- در تصمیمِ دوباره کوکیِ تازه را می‌خواند و صفحه‌ای را که کاربر می‌دید عوض می‌کرد.

رفع: `landingViewTerminal()` در `landingSlot.tsx` برای هر بازدیدِ صفحه یک تصمیم نگه می‌دارد. کوکی یک بار خوانده می‌شود، وقتی بستهٔ خودِ صفحه بار می‌شود، و دوباره فقط با ناوبریِ واقعی (shallow حساب نمی‌شود؛ ناوبریِ ناموفق تصمیم را عوض نمی‌کند).

سنجش با مرورگرِ تازه که ترمینالش وسطِ بازدید ساخته می‌شود:
- **زنده (سهم ۲۵٪):** ۳ از ۳ اجرا وسطِ بازدید عوض شد؛ CLS ۱٫۲۱ / ۰٫۰۱ / ۱٫۲۱.
- **با رفع:** ۰ از ۳؛ CLS صفر. لندینگ از صفحهٔ بعد می‌آید.

### 2026-11-22 — قاعدهٔ رول‌اوت کارت و فهرست factor-modal در کد (MR !1071، Draft)

`getServerSideProps` در `/s/*` تصمیم کارت را دیگر از GrowthBook درخواست نمی‌گیرد. قاعده در `doctorCardV2/gbArm.ts` (`CARD_ROLLOUT_IN_CODE`) است و فهرست در `FACTOR_MODAL_SLUGS`. رفتار با GrowthBook سالم همان قبل است و HTML تغییری نمی‌کند.

اگر GrowthBook سرور در ۵۰۰ میلی‌ثانیه بالا نیاید:
- **قبلاً:** آن صفحه کارت قدیمی می‌گرفت و همان در CDN کش می‌شد.
- **حالا:** صفحهٔ معمول را می‌گیرد، یعنی برای بی‌لاگین دوکارتی و برای گوشیِ لاگین‌کرده design2.
- **هزینه:** پرس‌وجوی `/v1/auth/me` برای گوشیِ لاگین‌کرده در این حالت هم انجام می‌شود. سقفش ۴۰۰ میلی‌ثانیه است و breaker دارد.

کارت جدید در مرورگر دیگر منتظر GrowthBook نمی‌ماند؛ قبلاً روی گوشی کند ۳ تا ۵ ثانیه در جستجوی داخل سایت صبر می‌کرد.

### 2026-11-23 — بی ناهمخوانیِ hydration روی `/s/*` (React #418/#423، MR !1100)

اولین رندرِ مرورگر روی همه‌ی صفحه‌های `/s/*` با HTMLِ سرور یکی نبود. React خطای #418/#423 می‌داد و **کلِ صفحه را در مرورگر از نو می‌ساخت**. این مشکل از پیش وجود داشت (fc15bfa7، main و زنده هر سه). دو المان مقصر بودند:
- خطِ «ویزیت آنلاین: …» که از `consult_services` ساخته می‌شود. سرور `window` ندارد و این خط را نمی‌کشید، ولی مرورگر در اولین رندر می‌کشید.
- گرهٔ پنهانِ «text» در `PlasmicSearch`.

هر دو حالا پشتِ `useHydrated` (`src/common/hooks/useHydrated.ts`، با `useSyncExternalStore`) هستند: روی سرور و در رندرِ hydration مقدارش `false` است و بلافاصله بعد از آن `true`. کارتی که بعد از hydration ساخته شود (ناوبری درون سایت، ردیف‌هایی که بعداً می‌رسند) از همان اولین رندر `true` می‌گیرد، پس هیچ فریمی بی‌قیمت نمی‌ماند.

**اندازه‌گیری روی بیلدِ production:**
- خطای React روی چهار صفحه از ۳۳ / ۳۳ / ۸ / ۰ به صفر رسید.
- HTMLِ سرور برای phone، desktop و Googlebot یکسان ماند.
- قیمتِ کارتِ قدیمی دیده می‌شود.
- FCP منهای TTFB (3G کند، CPU×4) تغییری نکرد: ۹٫۴ ثانیه در برابرِ ۹٫۵ ثانیه.

**تله:** `useClientMounted` (`useEffect` + `useState`) برای کارتی که دیر mount می‌شود یک فریمِ خالی می‌گذارد. برای جلوگیری از ناهمخوانیِ hydration، `useHydrated` درست است.

### 2026-11-24 — INP: پیش‌نمایشِ پروفایل بعد از فریمِ لمس ساخته می‌شود (`ProfileNavigationPreview`)

دادهٔ کاربرِ واقعی (وب، موبایل، `/s/*`، p75): INP از ۴۷۴ms پیش از طرحِ کارت به ۵۳۰ms رسیده بود (مرزِ «ضعیف» ۵۰۰ms). پروفایلِ CPU روی گوشیِ CPU×4: کلیک روی کارت حدود ۱.۳ ثانیه پیش از اولین رسم کار می‌کرد. `routeChangeStart` داخلِ خودِ کلیک اجرا می‌شود (کلیک → `router.push`)، و پیش‌نمایشِ پروفایل (§۳.۱۹) همان‌جا ساخته می‌شد: سرِ پروفایلِ Plasmic (`ProfileHead`، `ProfileActions`، دکمه‌ها)، کارتِ واقعیِ نوبت (`Services`، زمانِ ویزیت آنلاین و سامان) و بعد محاسبهٔ استایل و چیدمانِ آن‌ها. هندلرِ کارت خودش فقط ~۱۰۰ms بود.

**اصلاح:** تصمیم (لمس بود؟ قبلاً دیده شده؟ دسکتاپ؟) همان‌جا گرفته می‌شود، ولی درخواست‌های کارتِ نوبت (`prefetchBookingPieces`) و ساختنِ پیش‌نمایش در کارِ بعدی، درست بعد از رسمِ فریمِ لمس (rAF + timeout) انجام می‌شود. لمس فوراً بازخوردِ فشردن (`PressFeedback`) را رسم می‌کند. محتوای پیش‌نمایش عوض نشده: همان سر، و اگر داده در کش باشد همان کارتِ واقعیِ نوبت، بدون اسکلت (تصمیمِ owner در §۳.۱۹). `markNavigationPreviewShown` هم فقط وقتی پیش‌نمایش واقعاً ساخته شد زده می‌شود. اگر دادهٔ صفحهٔ پروفایل زودتر برسد (`beforeHistoryChange`) یا مسیر عوض شود، پیش‌نمایشِ در صف لغو می‌شود و صفحه View Transitionِ خودش را دارد. در تبِ پنهان (بدون rAF) مستقیم با timeout می‌رود، مثل `useProgressiveMount`.

**اندازه‌گیری** (بیلدِ production در برابرِ سایتِ زنده، `/s/tehran/psychiatry/`، Pixel 7 شبیه‌سازی‌شده، CPU×4، لمس روی نامِ کارتِ دوم، ۵ اجرای یک‌درمیان):
- INP (طولِ رویدادِ کلیک تا رسم): میانه **۲۲۴۸ ← ۵۷۶ms** (۱۹۲۰–۲۴۳۲ در برابرِ ۴۲۴–۷۵۲).
- پردازشِ هندلرها: میانه ۱۲۸۰ ← ۱۳۹ms.
- همهٔ اجراها به پروفایل رسیدند.

**تله‌ها:**
- اولین تلاش فقط کارتِ نوبت را یک فریم عقب انداخت («اول اسکلت، بعد کارت»). INP کمی بهتر شد (~۸۳۰ms پردازش)، چون سرِ Plasmicِ پروفایل هم سنگین است. این راه با §۳.۱۹ (بدون اسکلت) هم نمی‌خواند و کنار گذاشته شد.
- پروفایلِ CPU که بعد از کلیک ادامه دارد، کارِ صفحهٔ بعد را هم نشان می‌دهد. برای جدا کردنِ کارِ خودِ کلیک، trace مرورگر (`EventDispatch click` و `UpdateLayoutTree` بعدش) یا LoAF (`DIV#__next.onclick`) را ببین.
- `act()` در jest کارِ React را فقط آخرِ خودش flush می‌کند. هر مرحلهٔ «بعد از رسم» را در `act` جدا منتظر بمان.

### 2026-11-24 — کارت جدید در دسکتاپ: چیدمان دوستونه با CSS از HTML سرور، و تقسیم ۵۰/۵۰ دسکتاپ (MR !1112 و بعدی)

چیدمان دسکتاپِ «زیرِ هم» (پروفایل | خط | ستونِ ۳۴۰px کادرها) اول (!1112) با `matchMedia` در layout effect کشیده می‌شد و فهرست تا آن لحظه پنهان می‌ماند. روی سایتِ زنده (`?dcard_qa=2`، ۱۴۴۰px) اولین نقاشی ۱٫۰ ثانیه بود و کارت‌ها ۴٫۳ ثانیه: برای نیمی از کاربرانِ دسکتاپ یعنی ~۳ ثانیه فهرستِ خالی و LCP دیرتر.

**حالا:** variantِ Tailwindِ `desk:` (`tailwind.config.js`) = `@media (min-width:768px) and (hover:hover) and (pointer:fine)` و فقط داخلِ کارتی که `data-dcard-cols` دارد. کلاس‌های دسکتاپ در همان مارک‌آپِ کارت‌اند، پس HTMLِ سرور خودش کارتِ دسکتاپ است: نه انتظار برای JS، نه پنهان کردنِ فهرست، نه عوض شدن بعد از نقاشی. `DESKTOP_GRID_CSS` هم در HTMLِ سرور است (`CardExperimentPrePaint`). `:is` (نه `:where`) چون variantهای سفارشی در stylesheet قبل از `md:` می‌آیند و باید از آن سنگین‌تر باشند.

**گوشی:** مارک‌آپِ گوشی = همان main + فقط کلاس‌ها/عنصرهای دسکتاپی (wrapperِ `display: contents`، خط و سطرِ آدرسِ `hidden`)؛ برای هر ۷ snapshot جدا چک شد.

**تله:** کلاسِ `transition-all` روی قابِ کارت، تغییرِ padding (۱۴→۱۶) را بعد از نمایش انیمیت می‌کرد؛ در دسکتاپ `transition-none`.

**تقسیم ۵۰/۵۰ دسکتاپ:** کوکیِ first-partyِ `dcard_desk` (۰–۹۹، ۱۸۰ روز) که سرور هرگز نمی‌خواند، پس کپیِ CDN تقسیم نمی‌شود؛ تصمیم در اسکریپتِ پیش‌نقاشی (و `readCardView` برای جستجوی داخلِ اپ). خاموش: `DESK_SPLIT_ON = false`.

**یافته‌ی جدا (کارِ این MR نیست):** روی سایتِ زنده با کارتِ امروز هم، در دسکتاپ ۱۴۴۰px، ردیفِ «مرتب‌سازی / تعداد نتیجه» یک‌بار ۱۴px پایین و بعد بالا می‌رود (دو layout-shiftِ ~۰٫۲۷، CLSِ ~۰٫۵۴، منبع: `SPAN.text-sm.font-semibold` و `resultCardsVerticalStack2`).

### 2026-11-24 — CLS: جای‌نگه‌دارِ کارت هم‌قدِ کارت‌های رسم‌شده (`cardHeight.ts`)

`shift_node` در RUM (وب و اپ، موبایل، `/s/*`، بعد از انتشارِ ۲۳ نوامبر) دو منبعِ بزرگِ پرش را نشان داد: فهرستِ نتایج (`PlasmicSearchResults_resultCardsVerticalStack2`) و جعبهٔ سئوی زیرش (`PlasmicSeoBoxInfo`). هر دو ۳۰۰ تا ۶۰۰ پیکسل بالا می‌رفتند، ۱ تا ۵ ثانیه بعد از یک لمس.

**علت:** در رندرِ سمتِ مرورگر («نمایش نتایج بیشتر»، رفتن به صفحهٔ دیگری داخلِ سایت) از کارتِ چهارم به بعد، هر کارت تا فریمِ خودش یک جای‌نگه‌دار است (`useProgressiveMount`، §۳.۳). ارتفاعِ این جای‌نگه‌دار ثابت ۳۲۵px بود، یعنی کارتِ امروز روی گوشی در ۲۶ سپتامبر. کارتِ جدید روی گوشی ۱۷۵ تا ۲۸۰px است (زنده: ۱۷۷ در عرضِ ۴۱۲، ۲۰۶ در ۳۹۰، ۲۷۸ در ۳۶۰). هر کارتی که جای جای‌نگه‌دارش را می‌گرفت، فهرست را ۵۰ تا ۱۵۰px کوتاه‌تر می‌کرد. اگر کاربر همان موقع اسکرول می‌کرد، فهرست و جعبهٔ سئو جلوی چشمش بالا می‌پریدند.

**اصلاح:** جای‌نگه‌دار هم‌قدِ کارت‌هایی است که همین صفحه واقعاً رسم کرده: میانهٔ ۱۵ ارتفاعِ آخر، که یک `ResizeObserver` روی ریشهٔ کارت‌ها (`setRefs`) می‌خواند. این روش خودش چیدمانی نمی‌خواند. ردیفِ تخصص (~۶۴px) و کارتِ داخلِ فهرستِ پنهان (۰) حساب نمی‌شوند. تا وقتی هیچ کارتی رسم نشده، و در طولِ hydration، همان ۳۲۵px می‌ماند، پس HTMLِ سرور و hydration دست نخورده‌اند.

**اندازه‌گیری** (بیلدِ production در برابرِ زنده، `/s/isfahan/orthopedics/`، Pixel 7، CPU×4، لمسِ «نمایش نتایج بیشتر» و بعد اسکرولِ کاربر تا پایینِ نتایجِ تازه):
- ارتفاعِ جای‌نگه‌دار: ۳۲۵px در برابرِ ۱۷۱px، یعنی کارتِ جدید ۱۷۷px منهای حاشیهٔ منفی‌اش.
- CLSِ بعد از رسیدنِ نتایجِ تازه، ۴ جفت اجرا: زنده ۰٫۳۱۴ / ۰٫۵۶۵ / ۰٫۰۵۴ / ۰٫۳۱۵، این شاخه ۰٫۰۰۴ / ۰٫۰۰۰۲ / ۰٫۰۰۰۲ / ۰.
- بازبینیِ مستقل سه نکته داشت که هر سه رفع شد: فقط فهرستِ اصلی حساب شود، فهرستِ تازه از صفر شروع کند، و حاشیه‌ها هم حساب شوند.

**مانده (کارِ جدا):** خودِ لحظهٔ رسیدنِ صفحهٔ دوم در همهٔ اجراها، هم روی زنده و هم روی این شاخه، یک پرشِ ~۰٫۳۵ دارد. فهرستِ در دید ۹۱۵ ← ۷۱۹px می‌شود و دکمهٔ «نمایش نتایج بیشتر» و دو بخشِ بعدش از دید بیرون می‌روند.

### 2026-11-24 — CLS: مراحلِ نوبت بدونِ لغزش ظاهر می‌شوند (`BookingStepsTransition`)

دومین منبعِ بزرگِ پرشِ شمرده‌شده روی `/s/*` در RUMِ صبحِ ۲۴ نوامبر (`div>div.bg-white.rounded-lg>div.flex.flex-col>div.fixed.flex`، ۷۴۴ بازدید، dy ≈ ۵۷۰px، `shift_page=other`) فیلترِ جستجو نبود: دکمهٔ ثابتِ «ادامه» در مرحلهٔ انتخابِ زمانِ `/booking/<slug>/` بود که کاربر از جستجو با ناوبریِ داخلِ سایت به آن می‌رسد، پس CLSاش به نامِ `/s/*` ثبت می‌شود. **علت:** مراحل با `Transition animation="bottom"` (translateY) ظاهر می‌شدند؛ عنصرِ دارای transform، containing blockِ فرزندِ `position: fixed` است، پس دکمه تا پایانِ لغزش (~۳ ثانیه روی گوشیِ کند) وسطِ صفحه می‌ماند و بعد پایین می‌افتاد. **اصلاح:** فقط محو شدن (opacity). **اندازه‌گیری** (Pixel 7، CPU×4، جستجو ← پروفایل ← «دریافت نوبت»): زنده ۰٫۲۳۹ (دکمه ۳۸۶ → ۸۳۴px)، این شاخه ۰. **تله:** هر wrapperِ انیمیشنی با transform دورِ نوارِ ثابتِ پایین همین کار را می‌کند (`booking/finalize` هم `animation="bottom"` دارد؛ اندازه نگرفته‌ام).

### 2026-11-24 — CLS: «نمایش نتایج بیشتر» کارتِ ویژهٔ بالای فهرست را نگه می‌دارد (`useSearch`)

در RUMِ صبحِ ۲۴ نوامبر بزرگ‌ترین منبعِ پرش روی `/s/*` جعبهٔ سئو (`PlasmicSeoBox_root>PlasmicSeoBoxInfo_root`) بود. **علت:** API جستجو `promoted_online_visit` را فقط در صفحهٔ ۱ می‌دهد؛ با لمسِ «نمایش نتایج بیشتر» پاسخِ صفحهٔ ۲ بدون آن می‌رسید، کارتِ ویژهٔ بالای فهرست حذف می‌شد و کلِ فهرست (۴ کارت، ~۲۴۳px) زیرِ دستِ کاربر بالا می‌پرید؛ جعبهٔ سئو و دکمه هم با آن.

**اصلاح:** `useSearch` کارتِ ویژهٔ صفحهٔ ۱ را برای همان جستجو (همان مسیر و پارامترها بدونِ `page`) نگه می‌دارد تا وقتی صفحهٔ بعد خودش کارتی نیاورده؛ جستجوی دیگر، یا ورود مستقیم به صفحهٔ ۲، کارتِ قبلی را نشان نمی‌دهد. HTMLِ سرور (صفحهٔ ۱) دست نخورده.

**اندازه‌گیری** (بیلدِ production در برابرِ زنده، `/s/isfahan/orthopedics/`، Pixel 7، CPU×4، لمسِ «نمایش نتایج بیشتر»): زنده در لحظهٔ رسیدنِ صفحهٔ ۲ کارت‌ها ۴۴→۴۰ و فهرست ۲۴۳px کوتاه می‌شود، پرش‌ها ۰٫۲۲۵ + ۰٫۱۲۹؛ این شاخه بدون کوتاه شدن، فقط ۰٫۱۲۹. **مانده (کارِ جدا):** همان ۰٫۱۲۹، یعنی جعبهٔ سئوِ دیده‌شده که با آمدنِ کارت‌های تازه پایین می‌رود (هم زنده و هم شاخه).
