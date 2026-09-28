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

## ۴. نقشه‌ی راه (به ترتیب اولویت)

| # | کار | وضعیت | یادداشت |
|---|---|---|---|
| 1 | RUM جابه‌جایی (۳.۱) | ✅ ساخته شد، منتظر deploy | یه هفته داده جمع کن، بعد p75 موبایل رو اینجا بنویس |
| 2 | کش CSR و prefetch روی intent (۳.۲) | ✅ ساخته شد، منتظر deploy | سهم `data_source=cache` رو دنبال کن |
| 3 | فیدبک فوری: skeleton صفحه‌ی مقصد روی `routeChangeStart` | ⏳ | الان فقط nprogress ۲ پیکسلی هست |
| 4 | ✅ **profile رندر موبایل** | انجام شد | بخش ۳.۳. مقصرها: کارت‌های خارج از صفحه، Dialogهای بسته، nprogress، و CSS سراسری |
| 4.1 | nprogress بدون reflow اجباری (نوار CSS خالص یا بدون trickle) | ⏳ کم‌ریسک | حدود ۵۰۰ms در ×4، و روی همه‌ی صفحه‌ها اثر داره |
| 4.2 | رندر تدریجی کارت‌های سرچ: چندتای اول همون لحظه، بقیه بعد از paint، یا `content-visibility: auto` برای کارت‌های بیرون از صفحه | ⏳ | فقط ۲ تا از ۲۰ کارت دیده می‌شن |
| 4.3 | Dialog تنبل: تا اولین باز شدن فقط trigger رندر بشه (توی `.plasmic/Dialog.tsx`) | ⏳ ریسک بصری | ۸۰ نمونه؛ کامپوننت design system سراسریه و باید ظاهر trigger دقیقاً حفظ بشه |
| 4.4 | CSS پروژه‌های Plasmic فقط در صفحه‌هایی که لازم دارن، نه global در `_app` | ✅ | ۳.۹ (`commons`)، ۳.۱۰ (Fragment)، ۳.۱۱ (`_app` ‏۳۷۸←۱۷۲KB)، ۳.۱۲ (resetهای تکراری)، ۳.۱۳ (Tailwind: جای کار نداره). بزرگ‌ترین باقی‌مونده CSS خود کارت‌های سرچه (واریانت‌های Plasmic) |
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
| قبل‌تر | DR-08: RUM برای Core Web Vitals صفحه‌های سرچ، lazy کردن firebase و GTM | `src/common/services/rum/webVitals.ts`، `_app.tsx` |
