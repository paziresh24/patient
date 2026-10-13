# منبع نشست در رویدادهای Splunk

`data.referrer` در «doctor profile page view» همان `document.referrer` است، و این مقدار در جابه‌جایی سمت کلاینت Next.js عوض نمی‌شود. یعنی اگر کاربر از گوگل روی `/s/…` بیاید و بعد روی پزشکی کلیک کند، یا از `/booking/…` به پروفایل برگردد، باز هم referrer «google.com» ثبت می‌شود. در سنجش ۲۰۲۶-۱۰-۱۱، referrer خام در ۸۸٪ بازدیدهای یکتای پزشک گوگل بود، ولی فقط ۵۲٪ این بازدیدها واقعاً با ورود از گوگل شروع شده بودند. تا الان برای جدا کردن این دو باید Splunkهای ناخدا و رخداد را با terminal_id به هم وصل می‌کردیم.

از این تغییر به بعد، هر رویداد ایندکس‌های پروفایل (`doctor-profile`، `center-profile`)، جستجو (`search`، مثل `search_view`) و نوبت‌دهی (`booking`، `booking-v2` ← `booking_events`) این فیلدها را در **سطح بالای رویداد** دارد (`src/common/analytics/sessionContext.ts`):

| فیلد | معنی |
|---|---|
| `nav_type` | `hard`: اولین صفحهٔ این document است. `client`: صفحه با جابه‌جایی کلاینت Next باز شده |
| `load_type` | `PerformanceNavigationTiming.type` همین document: `navigate`، `reload`، `back_forward` یا `prerender` |
| `prev_path` | pathname صفحهٔ قبل از آخرین جابه‌جایی کلاینت. در `hard` خالی است. query و hash ندارد |
| `entry_referrer` | `document.referrer` اولین صفحهٔ این تب. رشتهٔ خالی یعنی مستقیم، و `android-app://…` یعنی پوستهٔ اپ |
| `landing_path` | pathname اولین صفحهٔ این تب |
| `entry_at` | زمان ثبت ورود. `terminal_id` + `entry_at` یک نشست (تب) را مشخص می‌کند |

ورود هر تب **یک بار** در `sessionStorage` (کلید `p24_attr_session`) ذخیره می‌شود. این ذخیره با reload پاک نمی‌شود و تب جدید ورود جدید دارد. اگر کاربر در همان تب دوباره از گوگل وارد سایت شود، ورود اول باقی می‌ماند. ثبت ورود در همان `captureFirstTouchAttribution` در `_app` انجام می‌شود، کنار first-touch نود روزه در کوکی. اگر رویداد صفحه زودتر از effect مربوط به `_app` اجرا شود، `getNavigationContext` خودش ورود را ثبت می‌کند. `nav_type` و `prev_path` در `routeChangeStart` به‌روز می‌شوند، نه در `routeChangeComplete`، چون effectهای صفحهٔ جدید ممکن است زودتر اجرا شوند. اگر جابه‌جایی لغو شود یا شکست بخورد، این دو فیلد به مقدار قبلی برمی‌گردند. `data.referrer` قبلی دست‌نخورده می‌ماند.

## کوئری‌ها

### سهم ورود از گوگل در بازدیدهای یکتای پزشک در نشست (Splunk ناخدا)

همان معیار سنجش ۲۰۲۶-۱۰-۱۱ است، این بار بدون join:

```spl
index=profile event_type="doctor profile page view" entry_at=*
| eval tid=mvindex(terminal_id,0), eat=mvindex(entry_at,0), slug=mvindex('data.slug',0),
       eref=lower(mvindex(entry_referrer,0)), raw=lower(mvindex('data.referrer',0))
| dedup tid eat slug
| eval src=case(match(eref,"google\."),"google", eref=="","direct", match(eref,"^android-app://|^ios-app://"),"app",
                match(eref,"paziresh24\.com"),"internal", true(),"other_referral"),
       raw_google=if(match(raw,"google\."),1,0)
| stats count as doctor_visits, sum(raw_google) as raw_google by src
| eventstats sum(doctor_visits) as total, sum(raw_google) as raw_total
| eval share_pct=round(100*doctor_visits/total,1), raw_google_pct=round(100*raw_total/total,1)
| table src doctor_visits share_pct raw_google_pct
```

`share_pct` در ردیف `google` همان «ورود واقعی از گوگل» است. `raw_google_pct` عدد قدیمی را کنارش می‌گذارد تا این دو با هم مقایسه شوند.

### سهم نشست‌هایی که از گوگل وارد شده‌اند

هر نشست یک بار شمرده می‌شود:

```spl
index=profile entry_at=*
| eval tid=mvindex(terminal_id,0), eat=mvindex(entry_at,0), eref=lower(mvindex(entry_referrer,0))
| dedup tid eat
| eval google=if(match(eref,"google\."),1,0)
| stats count as sessions, sum(google) as google_sessions
| eval google_share_pct=round(100*google_sessions/sessions,1)
```

برای جستجو همین کوئری را با `index=p24_search_events_b event_type=search_view` اجرا کن (Splunk رخداد). برای نوبت‌دهی از `index=booking_events` استفاده کن.

### کنترل کیفیت داده بعد از استقرار

```spl
index=profile event_type="doctor profile page view" earliest=-1d
| eval nt=mvindex(nav_type,0), lt=mvindex(load_type,0),
       prev_kind=case(isnull(prev_path) OR prev_path=="","-", match(prev_path,"^/s/"),"/s/", match(prev_path,"^/booking/"),"/booking/", true(),"other")
| stats count by nt lt prev_kind
```

رویدادهای `hard` باید `prev_kind="-"` داشته باشند. سهم `client` با `prev_kind` برابر `/s/` همان کلیک از لیست است.
